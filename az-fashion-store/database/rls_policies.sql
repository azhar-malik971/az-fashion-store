-- ============================================================================
-- AZ Fashion Store — Row Level Security (RLS) policies
-- ----------------------------------------------------------------------------
-- Run AFTER database/schema.sql (Supabase SQL Editor).
--
-- Model:
--   * anon (public visitor)  : read active catalogue + settings, submit the
--                              contact form / newsletter, place guest orders
--                              ONLY through place_order() (no direct INSERT
--                              on orders, so prices/stock cannot be faked).
--   * authenticated customer : everything anon can do + own profile, orders,
--                              cart, wishlist, addresses, reviews.
--   * admin (profiles.role='admin') : full management of catalogue, orders,
--                              customers, inventory, inquiries, settings.
--   * service_role (backend) : bypasses RLS by design. Its key must ONLY
--                              exist on the server, never in frontend code.
--
-- Hiding admin buttons in the UI is NOT security; these policies plus the
-- backend's server-side role checks are.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- is_admin(): true when the signed-in user has role 'admin'.
-- SECURITY DEFINER so policies can read profiles without recursive RLS.
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
     where id = auth.uid() and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'grant execute on function public.is_admin() to anon, authenticated, service_role';
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- Role-escalation guard: a non-admin can never change profiles.role, even if
-- a policy mistake ever allowed the UPDATE. Only an admin or the backend
-- (service_role / direct SQL, auth.uid() is null) may change a role.
-- ----------------------------------------------------------------------------
create or replace function public.prevent_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'You cannot change your own role';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_escalation on public.profiles;
create trigger trg_prevent_role_escalation
  before update on public.profiles
  for each row execute function public.prevent_role_escalation();

-- ============================================================================
-- Enable RLS on every table (default-deny until a policy allows access)
-- ============================================================================
alter table public.profiles               enable row level security;
alter table public.categories             enable row level security;
alter table public.products               enable row level security;
alter table public.product_images         enable row level security;
alter table public.product_variants       enable row level security;
alter table public.carts                  enable row level security;
alter table public.cart_items             enable row level security;
alter table public.wishlists              enable row level security;
alter table public.wishlist_items         enable row level security;
alter table public.addresses              enable row level security;
alter table public.orders                 enable row level security;
alter table public.order_items            enable row level security;
alter table public.payments               enable row level security;
alter table public.reviews                enable row level security;
alter table public.inventory_logs         enable row level security;
alter table public.store_settings         enable row level security;
alter table public.contact_inquiries      enable row level security;
alter table public.newsletter_subscribers enable row level security;

-- ============================================================================
-- profiles — own row only; admin sees/manages all; role locked by trigger
-- ============================================================================
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (id = auth.uid() and role = 'customer');

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin"
  on public.profiles for update
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
  -- NOTE: changing `role` is additionally blocked for non-admins by the
  -- trg_prevent_role_escalation trigger above.

drop policy if exists "profiles_delete_admin" on public.profiles;
create policy "profiles_delete_admin"
  on public.profiles for delete
  using (public.is_admin());

-- ============================================================================
-- categories — public read (active), admin write
-- ============================================================================
drop policy if exists "categories_select_public" on public.categories;
create policy "categories_select_public"
  on public.categories for select
  using (is_active = true or public.is_admin());

drop policy if exists "categories_write_admin" on public.categories;
create policy "categories_write_admin"
  on public.categories for all
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- products — public read ACTIVE only; customers can never edit prices;
-- only admins create/update/delete (incl. seeing inactive products)
-- ============================================================================
drop policy if exists "products_select_active_or_admin" on public.products;
create policy "products_select_active_or_admin"
  on public.products for select
  using (status = 'active' or public.is_admin());

drop policy if exists "products_insert_admin" on public.products;
create policy "products_insert_admin"
  on public.products for insert
  with check (public.is_admin());

drop policy if exists "products_update_admin" on public.products;
create policy "products_update_admin"
  on public.products for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "products_delete_admin" on public.products;
create policy "products_delete_admin"
  on public.products for delete
  using (public.is_admin());

-- ============================================================================
-- product_images / product_variants — public read for active products,
-- admin write
-- ============================================================================
drop policy if exists "product_images_select_public" on public.product_images;
create policy "product_images_select_public"
  on public.product_images for select
  using (
    public.is_admin()
    or exists (select 1 from public.products p
                where p.id = product_id and p.status = 'active')
  );

drop policy if exists "product_images_write_admin" on public.product_images;
create policy "product_images_write_admin"
  on public.product_images for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "product_variants_select_public" on public.product_variants;
create policy "product_variants_select_public"
  on public.product_variants for select
  using (
    public.is_admin()
    or exists (select 1 from public.products p
                where p.id = product_id and p.status = 'active')
  );

drop policy if exists "product_variants_write_admin" on public.product_variants;
create policy "product_variants_write_admin"
  on public.product_variants for all
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- carts / cart_items — owner only (admin may inspect for support)
-- ============================================================================
drop policy if exists "carts_owner" on public.carts;
create policy "carts_owner"
  on public.carts for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists "cart_items_owner" on public.cart_items;
create policy "cart_items_owner"
  on public.cart_items for all
  using (
    public.is_admin()
    or exists (select 1 from public.carts c
                where c.id = cart_id and c.user_id = auth.uid())
  )
  with check (
    public.is_admin()
    or exists (select 1 from public.carts c
                where c.id = cart_id and c.user_id = auth.uid())
  );

-- ============================================================================
-- wishlists / wishlist_items — owner only
-- ============================================================================
drop policy if exists "wishlists_owner" on public.wishlists;
create policy "wishlists_owner"
  on public.wishlists for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists "wishlist_items_owner" on public.wishlist_items;
create policy "wishlist_items_owner"
  on public.wishlist_items for all
  using (
    public.is_admin()
    or exists (select 1 from public.wishlists w
                where w.id = wishlist_id and w.user_id = auth.uid())
  )
  with check (
    public.is_admin()
    or exists (select 1 from public.wishlists w
                where w.id = wishlist_id and w.user_id = auth.uid())
  );

-- ============================================================================
-- addresses — owner only
-- ============================================================================
drop policy if exists "addresses_owner" on public.addresses;
create policy "addresses_owner"
  on public.addresses for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- ============================================================================
-- orders — customers read ONLY their own; admins read/manage all.
-- No direct INSERT/UPDATE/DELETE for customers: orders are created through
-- place_order() and cancelled through cancel_order() (both SECURITY
-- DEFINER), so totals, prices and stock can never be forged from a browser.
-- Guest order tracking (order number + phone) goes through the backend.
-- ============================================================================
drop policy if exists "orders_select_own_or_admin" on public.orders;
create policy "orders_select_own_or_admin"
  on public.orders for select
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "orders_update_admin" on public.orders;
create policy "orders_update_admin"
  on public.orders for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "orders_delete_admin" on public.orders;
create policy "orders_delete_admin"
  on public.orders for delete
  using (public.is_admin());
-- (No INSERT policy on purpose — see place_order().)

-- ============================================================================
-- order_items — visible with their order; writable by admin only
-- ============================================================================
drop policy if exists "order_items_select_own_or_admin" on public.order_items;
create policy "order_items_select_own_or_admin"
  on public.order_items for select
  using (
    public.is_admin()
    or exists (select 1 from public.orders o
                where o.id = order_id and o.user_id = auth.uid())
  );

drop policy if exists "order_items_write_admin" on public.order_items;
create policy "order_items_write_admin"
  on public.order_items for all
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- payments — owner can view own payment status; admin manages.
-- (No card data is ever stored in this table.)
-- ============================================================================
drop policy if exists "payments_select_own_or_admin" on public.payments;
create policy "payments_select_own_or_admin"
  on public.payments for select
  using (
    public.is_admin()
    or exists (select 1 from public.orders o
                where o.id = order_id and o.user_id = auth.uid())
  );

drop policy if exists "payments_write_admin" on public.payments;
create policy "payments_write_admin"
  on public.payments for all
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- reviews — public read APPROVED; signed-in customers write their own
-- (verified_purchase is set by the backend, never trusted from the client);
-- admin moderates (approve/reject/delete).
-- ============================================================================
drop policy if exists "reviews_select_approved_or_own_or_admin" on public.reviews;
create policy "reviews_select_approved_or_own_or_admin"
  on public.reviews for select
  using (status = 'approved' or user_id = auth.uid() or public.is_admin());

drop policy if exists "reviews_insert_own" on public.reviews;
create policy "reviews_insert_own"
  on public.reviews for insert
  with check (
    user_id = auth.uid()
    and verified_purchase = false        -- backend flips this after checking
    and status = 'pending'               -- orders; admin approves
  );

drop policy if exists "reviews_update_own_or_admin" on public.reviews;
create policy "reviews_update_own_or_admin"
  on public.reviews for update
  using (user_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (user_id = auth.uid() and status = 'pending'
        and verified_purchase = false)
  );

drop policy if exists "reviews_delete_own_or_admin" on public.reviews;
create policy "reviews_delete_own_or_admin"
  on public.reviews for delete
  using (user_id = auth.uid() or public.is_admin());

-- ============================================================================
-- inventory_logs — admin only (contains internal stock movements)
-- ============================================================================
drop policy if exists "inventory_logs_admin" on public.inventory_logs;
create policy "inventory_logs_admin"
  on public.inventory_logs for all
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- store_settings — public read (name, WhatsApp, delivery fee...),
-- admin write
-- ============================================================================
drop policy if exists "store_settings_select_public" on public.store_settings;
create policy "store_settings_select_public"
  on public.store_settings for select
  using (true);

drop policy if exists "store_settings_write_admin" on public.store_settings;
create policy "store_settings_write_admin"
  on public.store_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- contact_inquiries — anyone may submit; only admin may read/manage
-- (contains private customer messages)
-- ============================================================================
drop policy if exists "contact_insert_public" on public.contact_inquiries;
create policy "contact_insert_public"
  on public.contact_inquiries for insert
  with check (true);

drop policy if exists "contact_select_admin" on public.contact_inquiries;
create policy "contact_select_admin"
  on public.contact_inquiries for select
  using (public.is_admin());

drop policy if exists "contact_update_admin" on public.contact_inquiries;
create policy "contact_update_admin"
  on public.contact_inquiries for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "contact_delete_admin" on public.contact_inquiries;
create policy "contact_delete_admin"
  on public.contact_inquiries for delete
  using (public.is_admin());

-- ============================================================================
-- newsletter_subscribers — anyone may subscribe; only admin may read the list
-- ============================================================================
drop policy if exists "newsletter_insert_public" on public.newsletter_subscribers;
create policy "newsletter_insert_public"
  on public.newsletter_subscribers for insert
  with check (true);

drop policy if exists "newsletter_select_admin" on public.newsletter_subscribers;
create policy "newsletter_select_admin"
  on public.newsletter_subscribers for select
  using (public.is_admin());

drop policy if exists "newsletter_write_admin" on public.newsletter_subscribers;
create policy "newsletter_write_admin"
  on public.newsletter_subscribers for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "newsletter_delete_admin" on public.newsletter_subscribers;
create policy "newsletter_delete_admin"
  on public.newsletter_subscribers for delete
  using (public.is_admin());

-- ============================================================================
-- Supabase Storage — bucket "product-images"
-- ----------------------------------------------------------------------------
-- First create the bucket (Dashboard -> Storage -> New bucket):
--   Name: product-images   Public bucket: ON (images are public product
--   photos; writes are still restricted by the policies below).
-- Equivalent SQL (safe to run instead of using the dashboard):
--
--   insert into storage.buckets (id, name, public)
--   values ('product-images', 'product-images', true)
--   on conflict (id) do nothing;
--
-- Policies: anyone may READ product images; only admins may upload,
-- replace or delete them. The backend validates file type/size before
-- upload; also set bucket limits in the dashboard (e.g. 5 MB, image/*).
-- ============================================================================
do $$
begin
  if exists (select 1 from information_schema.tables
             where table_schema = 'storage' and table_name = 'objects') then

    -- create the bucket if it does not exist yet
    insert into storage.buckets (id, name, public)
    values ('product-images', 'product-images', true)
    on conflict (id) do nothing;

    execute 'drop policy if exists "product_images_public_read" on storage.objects';
    execute $p$
      create policy "product_images_public_read"
        on storage.objects for select
        using (bucket_id = 'product-images')
    $p$;

    execute 'drop policy if exists "product_images_admin_insert" on storage.objects';
    execute $p$
      create policy "product_images_admin_insert"
        on storage.objects for insert
        with check (bucket_id = 'product-images' and public.is_admin())
    $p$;

    execute 'drop policy if exists "product_images_admin_update" on storage.objects';
    execute $p$
      create policy "product_images_admin_update"
        on storage.objects for update
        using (bucket_id = 'product-images' and public.is_admin())
        with check (bucket_id = 'product-images' and public.is_admin())
    $p$;

    execute 'drop policy if exists "product_images_admin_delete" on storage.objects';
    execute $p$
      create policy "product_images_admin_delete"
        on storage.objects for delete
        using (bucket_id = 'product-images' and public.is_admin())
    $p$;
  end if;
end $$;

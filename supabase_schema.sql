-- ==========================================================
-- UNIQDROP E-COMMERCE SUPABASE HIGH-SECURITY POSTGRESQL SCHEMA
-- Execute this SQL script in Supabase Dashboard -> SQL Editor
-- ==========================================================

-- Enable UUID extension if needed
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  image TEXT,
  icon_name TEXT DEFAULT 'Layers',
  item_count INT DEFAULT 0,
  subcategories JSONB DEFAULT '[]'::jsonb,
  is_featured BOOLEAN DEFAULT true,
  display_order INT DEFAULT 0,
  is_deleted BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. PRODUCTS TABLE
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL,
  subcategory TEXT,
  brand TEXT,
  sku TEXT UNIQUE NOT NULL,
  regular_price NUMERIC(10, 2) NOT NULL,
  sale_price NUMERIC(10, 2) NOT NULL,
  cost_price NUMERIC(10, 2),
  discount_percentage INT DEFAULT 0,
  stock_quantity INT DEFAULT 0,
  low_stock_threshold INT DEFAULT 5,
  rating NUMERIC(3, 2) DEFAULT 0,
  review_count INT DEFAULT 0,
  images JSONB DEFAULT '[]'::jsonb,
  video_url TEXT,
  short_description TEXT,
  full_description TEXT NOT NULL,
  features JSONB DEFAULT '[]'::jsonb,
  specifications JSONB DEFAULT '{}'::jsonb,
  variations JSONB DEFAULT '[]'::jsonb,
  colors JSONB DEFAULT '[]'::jsonb,
  sizes JSONB DEFAULT '[]'::jsonb,
  is_new BOOLEAN DEFAULT false,
  is_trending BOOLEAN DEFAULT false,
  is_best_seller BOOLEAN DEFAULT false,
  is_featured BOOLEAN DEFAULT false,
  is_flash_sale BOOLEAN DEFAULT false,
  require_advance_delivery BOOLEAN DEFAULT false,
  advance_delivery_amount NUMERIC(10, 2) DEFAULT 0,
  tags JSONB DEFAULT '[]'::jsonb,
  seo_title TEXT,
  seo_description TEXT,
  seo_keywords JSONB DEFAULT '[]'::jsonb,
  display_order INT DEFAULT NULL,
  is_deleted BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. CUSTOMERS TABLE
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY CHECK (length(btrim(id)) BETWEEN 1 AND 120),
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  email TEXT CHECK (
    email IS NULL
    OR btrim(email) = ''
    OR (
      length(btrim(email)) BETWEEN 3 AND 160
      AND email ~* '^[^\s@<>()\[\]\\,;:"?&#/]+@[^\s@<>()\[\]\\,;:"?&#/]+\.[^\s@<>()\[\]\\,;:"?&#/]{2,}$'
    )
  ),
  phone TEXT CHECK (phone IS NULL OR btrim(phone) = '' OR length(btrim(phone)) <= 24),
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Suspended', 'Blocked')),
  joined_date DATE DEFAULT CURRENT_DATE,
  total_orders INT NOT NULL DEFAULT 0 CHECK (total_orders >= 0),
  total_spent NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (total_spent >= 0),
  addresses JSONB DEFAULT '[]'::jsonb,
  wishlist JSONB DEFAULT '[]'::jsonb,
  internal_notes TEXT DEFAULT '' CHECK (internal_notes IS NULL OR length(internal_notes) <= 4000),
  password_hash TEXT,
  reset_password_token TEXT,
  reset_password_expires BIGINT,
  token_version INT NOT NULL DEFAULT 1 CHECK (token_version >= 1),
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
REVOKE ALL ON TABLE public.customers FROM PUBLIC, anon, authenticated;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers FORCE ROW LEVEL SECURITY;

-- 4. BANNERS TABLE
CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT,
  image TEXT,
  image_url TEXT NOT NULL,
  mobile_image_url TEXT,
  badge TEXT,
  link_url TEXT,
  button_text TEXT,
  position TEXT DEFAULT 'home_hero',
  is_active BOOLEAN DEFAULT true,
  display_order INT DEFAULT 0,
  is_deleted BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. COUPONS TABLE
CREATE TABLE IF NOT EXISTS coupons (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed', 'free_shipping')),
  discount_value NUMERIC(10, 2) NOT NULL,
  min_purchase NUMERIC(10, 2) DEFAULT 0,
  max_discount NUMERIC(10, 2),
  expiry_date DATE NOT NULL,
  usage_limit INT,
  used_count INT DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  is_deleted BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. ORDERS TABLE
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  customer_name TEXT NOT NULL,
  customer_email TEXT,
  customer_phone TEXT NOT NULL,
  shipping_address JSONB NOT NULL,
  delivery_location TEXT NOT NULL,
  delivery_fee NUMERIC(10, 2) NOT NULL,
  items JSONB NOT NULL,
  subtotal NUMERIC(10, 2) NOT NULL,
  discount_amount NUMERIC(10, 2) DEFAULT 0,
  coupon_code TEXT,
  total_amount NUMERIC(10, 2) NOT NULL,
  payment_method TEXT NOT NULL,
  payment_status TEXT DEFAULT 'Pending',
  order_status TEXT DEFAULT 'Pending',
  tracking_history JSONB DEFAULT '[]'::jsonb,
  customer_notes TEXT,
  internal_notes TEXT,
  is_deleted BOOLEAN DEFAULT false
);

-- 7. REVIEWS TABLE
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  rating NUMERIC NOT NULL,
  comment TEXT NOT NULL,
  date TEXT,
  verified_purchase BOOLEAN DEFAULT false,
  user_image TEXT,
  status TEXT DEFAULT 'Approved',
  is_deleted BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7.1 CUSTOMER REVIEWS (IMAGE REVIEWS) TABLE
CREATE TABLE IF NOT EXISTS customer_reviews (
  id TEXT PRIMARY KEY,
  image TEXT NOT NULL,
  title TEXT,
  display_order INT DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  is_deleted BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. SETTINGS TABLE
CREATE TABLE IF NOT EXISTS store_settings (
  id INT PRIMARY KEY DEFAULT 1,
  store_name TEXT DEFAULT 'UniqDrop',
  logo_url TEXT,
  footer_logo_url TEXT,
  footer_description TEXT,
  favicon_url TEXT,
  primary_color TEXT DEFAULT '#0284c7',
  secondary_color TEXT DEFAULT '#0f172a',
  accent_color TEXT DEFAULT '#10b981',
  support_email TEXT DEFAULT 'support@uniqdrop.com',
  support_phone TEXT DEFAULT '+8801914575749',
  whatsapp_number TEXT,
  support_address TEXT DEFAULT 'Kazi Office, 27 Road, Tongi West, Gazipur - 1751, Bangladesh',
  delivery_charge_inside_dhaka NUMERIC(10, 2) DEFAULT 60,
  delivery_charge_outside_dhaka NUMERIC(10, 2) DEFAULT 120,
  min_order_amount NUMERIC(10, 2) DEFAULT 0,
  free_shipping_threshold NUMERIC(10, 2) DEFAULT 3000,
  announcement_text TEXT,
  flash_sale_active BOOLEAN DEFAULT true,
  flash_sale_end_time TEXT,
  enable_advance_delivery_payment BOOLEAN DEFAULT false,
  advance_delivery_amount NUMERIC(10, 2) DEFAULT 0,
  advance_delivery_instruction TEXT,
  bkash_number TEXT,
  nagad_number TEXT,
  rocket_number TEXT,
  facebook_page_url TEXT,
  instagram_url TEXT,
  youtube_url TEXT,
  tiktok_url TEXT,
  about_page JSONB DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT single_row CHECK (id = 1)
);

-- INDEXES FOR FAST QUERYING
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(customer_phone);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(order_status);
CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code);

-- ALTER TABLE STATEMENTS FOR SOFT-DELETE COLUMNS & NEW ATTRIBUTES
ALTER TABLE IF EXISTS categories ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;
ALTER TABLE IF EXISTS categories ADD COLUMN IF NOT EXISTS display_order INT DEFAULT 0;
ALTER TABLE IF EXISTS categories ADD COLUMN IF NOT EXISTS icon_name TEXT DEFAULT 'Layers';
ALTER TABLE IF EXISTS products ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;
ALTER TABLE IF EXISTS products ADD COLUMN IF NOT EXISTS display_order INT DEFAULT NULL;
ALTER TABLE IF EXISTS customers ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;
ALTER TABLE IF EXISTS customers ADD COLUMN IF NOT EXISTS wishlist JSONB DEFAULT '[]'::jsonb;
ALTER TABLE IF EXISTS banners ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;
ALTER TABLE IF EXISTS coupons ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;
ALTER TABLE IF EXISTS orders ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;
ALTER TABLE IF EXISTS reviews ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;

-- ==========================================================
-- HIGH-SECURITY ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================================

-- Helper Function to check Admin or Service Role
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT COALESCE(
    ((select auth.jwt()) ->> 'role') = 'service_role'
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin',
    false
  );
$$;

-- ENABLE RLS ON ALL TABLES
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

-- 1. PRODUCTS POLICIES
DROP POLICY IF EXISTS "Public Read Access" ON public.products;
DROP POLICY IF EXISTS "Full Access" ON public.products;
DROP POLICY IF EXISTS "Public Read Products" ON public.products;
DROP POLICY IF EXISTS "Admin Insert Products" ON public.products;
DROP POLICY IF EXISTS "Admin Update Products" ON public.products;
DROP POLICY IF EXISTS "Admin Delete Products" ON public.products;

CREATE POLICY "Public Read Products" ON public.products FOR SELECT USING (is_deleted IS NOT TRUE OR public.is_admin());
CREATE POLICY "Admin Insert Products" ON public.products FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "Admin Update Products" ON public.products FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin Delete Products" ON public.products FOR DELETE USING (public.is_admin());

-- 2. CATEGORIES POLICIES
DROP POLICY IF EXISTS "Public Read Access" ON public.categories;
DROP POLICY IF EXISTS "Full Access" ON public.categories;
DROP POLICY IF EXISTS "Public Read Categories" ON public.categories;
DROP POLICY IF EXISTS "Admin Insert Categories" ON public.categories;
DROP POLICY IF EXISTS "Admin Update Categories" ON public.categories;
DROP POLICY IF EXISTS "Admin Delete Categories" ON public.categories;

CREATE POLICY "Public Read Categories" ON public.categories FOR SELECT USING (is_deleted IS NOT TRUE OR public.is_admin());
CREATE POLICY "Admin Insert Categories" ON public.categories FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "Admin Update Categories" ON public.categories FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin Delete Categories" ON public.categories FOR DELETE USING (public.is_admin());

-- 3. BANNERS POLICIES
DROP POLICY IF EXISTS "Public Read Access" ON public.banners;
DROP POLICY IF EXISTS "Full Access" ON public.banners;
DROP POLICY IF EXISTS "Public Read Banners" ON public.banners;
DROP POLICY IF EXISTS "Admin Insert Banners" ON public.banners;
DROP POLICY IF EXISTS "Admin Update Banners" ON public.banners;
DROP POLICY IF EXISTS "Admin Delete Banners" ON public.banners;

CREATE POLICY "Public Read Banners" ON public.banners FOR SELECT USING ((is_active = true AND is_deleted IS NOT TRUE) OR public.is_admin());
CREATE POLICY "Admin Insert Banners" ON public.banners FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "Admin Update Banners" ON public.banners FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin Delete Banners" ON public.banners FOR DELETE USING (public.is_admin());

-- 4. COUPONS POLICIES
DROP POLICY IF EXISTS "Public Read Access" ON public.coupons;
DROP POLICY IF EXISTS "Full Access" ON public.coupons;
DROP POLICY IF EXISTS "Public Read Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admin Insert Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admin Update Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admin Delete Coupons" ON public.coupons;

CREATE POLICY "Public Read Coupons" ON public.coupons FOR SELECT USING ((is_active = true AND is_deleted IS NOT TRUE) OR public.is_admin());
CREATE POLICY "Admin Insert Coupons" ON public.coupons FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "Admin Update Coupons" ON public.coupons FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin Delete Coupons" ON public.coupons FOR DELETE USING (public.is_admin());

-- 5. STORE SETTINGS POLICIES
DROP POLICY IF EXISTS "Public Read Access" ON public.store_settings;
DROP POLICY IF EXISTS "Full Access" ON public.store_settings;
DROP POLICY IF EXISTS "Public Read Settings" ON public.store_settings;
DROP POLICY IF EXISTS "Admin Insert Settings" ON public.store_settings;
DROP POLICY IF EXISTS "Admin Update Settings" ON public.store_settings;
DROP POLICY IF EXISTS "Admin Delete Settings" ON public.store_settings;

CREATE POLICY "Public Read Settings" ON public.store_settings FOR SELECT USING (true);
CREATE POLICY "Admin Insert Settings" ON public.store_settings FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "Admin Update Settings" ON public.store_settings FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin Delete Settings" ON public.store_settings FOR DELETE USING (public.is_admin());

-- 6. CUSTOMERS POLICIES
DROP POLICY IF EXISTS "Public Read Access" ON public.customers;
DROP POLICY IF EXISTS "Full Access" ON public.customers;
DROP POLICY IF EXISTS "Customer Self Read" ON public.customers;
DROP POLICY IF EXISTS "Customer Self Register" ON public.customers;
DROP POLICY IF EXISTS "Customer Self Update" ON public.customers;
DROP POLICY IF EXISTS "Admin Delete Customers" ON public.customers;

CREATE POLICY "Customer Self Read" ON public.customers FOR SELECT USING (
  id = auth.uid()::text 
  OR (auth.jwt() ->> 'email') IS NOT NULL AND email = (auth.jwt() ->> 'email')
  OR public.is_admin()
);
CREATE POLICY "Customer Self Register" ON public.customers FOR INSERT WITH CHECK (
  id = auth.uid()::text 
  OR (auth.jwt() ->> 'email') IS NOT NULL AND email = (auth.jwt() ->> 'email')
  OR public.is_admin()
);
CREATE POLICY "Customer Self Update" ON public.customers FOR UPDATE 
USING (
  id = auth.uid()::text 
  OR (auth.jwt() ->> 'email') IS NOT NULL AND email = (auth.jwt() ->> 'email')
  OR public.is_admin()
)
WITH CHECK (
  public.is_admin() OR (status IS NOT DISTINCT FROM 'Active')
);
CREATE POLICY "Admin Delete Customers" ON public.customers FOR DELETE USING (public.is_admin());

-- 7. ORDERS POLICIES
DROP POLICY IF EXISTS "Public Read Access" ON public.orders;
DROP POLICY IF EXISTS "Full Access" ON public.orders;
DROP POLICY IF EXISTS "Customer Read Own Orders" ON public.orders;
DROP POLICY IF EXISTS "Public Create Orders" ON public.orders;
DROP POLICY IF EXISTS "Admin Update Orders" ON public.orders;
DROP POLICY IF EXISTS "Admin Delete Orders" ON public.orders;

CREATE POLICY "Customer Read Own Orders" ON public.orders FOR SELECT USING (
  (((select auth.jwt()) ->> 'email') IS NOT NULL AND customer_email = ((select auth.jwt()) ->> 'email'))
  OR (select public.is_admin())
);
CREATE POLICY "Public Create Orders" ON public.orders FOR INSERT WITH CHECK (
  (select public.is_admin())
  OR (id IS NOT NULL AND customer_phone IS NOT NULL AND length(trim(customer_phone)) >= 10 AND total_amount >= 0)
);
CREATE POLICY "Admin Update Orders" ON public.orders FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin Delete Orders" ON public.orders FOR DELETE USING (public.is_admin());

-- 8. REVIEWS POLICIES
DROP POLICY IF EXISTS "Public Read Access" ON public.reviews;
DROP POLICY IF EXISTS "Full Access" ON public.reviews;
DROP POLICY IF EXISTS "Public Read Approved Reviews" ON public.reviews;
DROP POLICY IF EXISTS "Public Submit Review" ON public.reviews;
DROP POLICY IF EXISTS "Admin Moderate Reviews" ON public.reviews;
DROP POLICY IF EXISTS "Admin Delete Reviews" ON public.reviews;

CREATE POLICY "Public Read Approved Reviews" ON public.reviews FOR SELECT USING ((status = 'Approved' AND is_deleted IS NOT TRUE) OR public.is_admin());
CREATE POLICY "Public Submit Review" ON public.reviews FOR INSERT WITH CHECK (true);
CREATE POLICY "Admin Moderate Reviews" ON public.reviews FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin Delete Reviews" ON public.reviews FOR DELETE USING (public.is_admin());

-- 9. CUSTOMER REVIEWS (IMAGES) POLICIES
DROP POLICY IF EXISTS "Public Read Access" ON public.customer_reviews;
DROP POLICY IF EXISTS "Full Access" ON public.customer_reviews;
DROP POLICY IF EXISTS "Public Read Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Insert Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Update Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Delete Customer Reviews" ON public.customer_reviews;

CREATE POLICY "Public Read Customer Reviews" ON public.customer_reviews FOR SELECT USING ((is_active = true AND is_deleted IS NOT TRUE) OR public.is_admin());
CREATE POLICY "Admin Insert Customer Reviews" ON public.customer_reviews FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "Admin Update Customer Reviews" ON public.customer_reviews FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin Delete Customer Reviews" ON public.customer_reviews FOR DELETE USING (public.is_admin());

-- 10. STAFF MEMBERS TABLE
CREATE TABLE IF NOT EXISTS public.staff_members (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'Order Handler',
  status TEXT NOT NULL DEFAULT 'Active',
  permissions JSONB DEFAULT '{}'::jsonb,
  last_login TIMESTAMPTZ,
  password_hash TEXT,
  is_deleted BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin Full Staff Access" ON public.staff_members FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 11. ACTIVITY LOGS TABLE
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id TEXT PRIMARY KEY,
  staff_id TEXT,
  staff_name TEXT NOT NULL,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  details JSONB DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin Full Activity Logs Access" ON public.activity_logs FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 12. PRODUCT ATTRIBUTES TABLE
CREATE TABLE IF NOT EXISTS public.product_attributes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL DEFAULT 'button',
  values JSONB DEFAULT '[]'::jsonb,
  is_active BOOLEAN DEFAULT true,
  display_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.product_attributes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read Active Attributes" ON public.product_attributes FOR SELECT USING (is_active = true OR public.is_admin());
CREATE POLICY "Admin Manage Attributes" ON public.product_attributes FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 12b. BRANDS TABLE
CREATE TABLE IF NOT EXISTS public.brands (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  origin TEXT DEFAULT '',
  is_official BOOLEAN DEFAULT TRUE,
  logo_url TEXT,
  website TEXT,
  description TEXT,
  is_deleted BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read Brands" ON public.brands FOR SELECT USING ((is_deleted IS NOT TRUE) OR public.is_admin());
CREATE POLICY "Admin Manage Brands" ON public.brands FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 13. SHIPPING ZONES TABLE
CREATE TABLE IF NOT EXISTS public.shipping_zones (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  rate NUMERIC(10, 2) NOT NULL DEFAULT 60,
  free_shipping_threshold NUMERIC(10, 2) DEFAULT 0,
  estimated_delivery_days TEXT DEFAULT '1-2 Days',
  cod_available BOOLEAN DEFAULT true,
  extra_kg_rate NUMERIC(10, 2) DEFAULT 20,
  districts JSONB DEFAULT '[]'::jsonb,
  is_active BOOLEAN DEFAULT true,
  display_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read Active Shipping Zones" ON public.shipping_zones FOR SELECT USING (is_active = true OR public.is_admin());
CREATE POLICY "Admin Manage Shipping Zones" ON public.shipping_zones FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 14. STOCK MOVEMENTS LEDGER TABLE
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  variant_id TEXT,
  variant_title TEXT,
  change_qty INT NOT NULL,
  balance_qty INT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT,
  staff_name TEXT DEFAULT 'System',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin Manage Stock Movements" ON public.stock_movements FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 15. CONTACT FORM MESSAGES TABLE
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id TEXT PRIMARY KEY CHECK (length(btrim(id)) BETWEEN 1 AND 120),
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  email TEXT NOT NULL CHECK (
    length(btrim(email)) BETWEEN 3 AND 160
    AND email ~* '^[^\s@<>()\[\]\\,;:"?&#/]+@[^\s@<>()\[\]\\,;:"?&#/]+\.[^\s@<>()\[\]\\,;:"?&#/]{2,}$'
  ),
  subject TEXT NOT NULL DEFAULT 'General Inquiry' CHECK (length(btrim(subject)) BETWEEN 1 AND 200),
  message TEXT NOT NULL CHECK (length(btrim(message)) BETWEEN 1 AND 3000),
  status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'replied')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  replied_at TIMESTAMPTZ,
  admin_notes TEXT CHECK (admin_notes IS NULL OR length(admin_notes) <= 2000),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at ON public.contact_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_messages_active_created_at ON public.contact_messages(created_at DESC) WHERE is_deleted IS NOT TRUE;
REVOKE ALL ON TABLE public.contact_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON TABLE public.contact_messages TO authenticated;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY "Staff View Contact Messages" ON public.contact_messages FOR SELECT TO authenticated USING ((SELECT private.has_staff_permission('customers'::text, 'view'::text)));
CREATE POLICY "Staff Update Contact Messages" ON public.contact_messages FOR UPDATE TO authenticated USING ((SELECT private.has_staff_permission('customers'::text, 'edit'::text))) WITH CHECK ((SELECT private.has_staff_permission('customers'::text, 'edit'::text)));
CREATE POLICY "Staff Delete Contact Messages" ON public.contact_messages FOR DELETE TO authenticated USING ((SELECT private.has_staff_permission('customers'::text, 'delete'::text)));

-- 16. BUSINESS EXPENSES TABLE
CREATE TABLE IF NOT EXISTS public.expenses (
  id TEXT PRIMARY KEY,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  category TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  note TEXT,
  payment_method TEXT DEFAULT 'Cash',
  recorded_by TEXT DEFAULT 'Admin',
  receipt_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  is_deleted BOOLEAN DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON public.expenses(category);
CREATE INDEX IF NOT EXISTS idx_expenses_created_at ON public.expenses(created_at DESC);
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin Manage Expenses" ON public.expenses FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 17. BANGLADESHI SMS GATEWAY DELIVERY LOGS
CREATE TABLE IF NOT EXISTS public.sms_logs (
  id TEXT PRIMARY KEY,
  order_id TEXT,
  phone TEXT NOT NULL,
  template_key TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  provider TEXT,
  provider_response TEXT,
  http_status INT,
  attempts INT DEFAULT 1,
  max_attempts INT DEFAULT 3,
  error TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_sms_logs_order_id ON public.sms_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_sms_logs_status ON public.sms_logs(status);
CREATE INDEX IF NOT EXISTS idx_sms_logs_created_at ON public.sms_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sms_logs_phone ON public.sms_logs(phone);
ALTER TABLE public.sms_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin Manage SMS Logs" ON public.sms_logs FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 18. FAKE ORDER GUARD & FRAUD PREVENTION (Phase 1)
CREATE TABLE IF NOT EXISTS public.guard_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  ip_block_enabled BOOLEAN NOT NULL DEFAULT true,
  auto_block_ip_on_cancel BOOLEAN NOT NULL DEFAULT false,
  phone_blacklist_enabled BOOLEAN NOT NULL DEFAULT true,
  fake_number_detection_enabled BOOLEAN NOT NULL DEFAULT true,
  device_fingerprint_block_enabled BOOLEAN NOT NULL DEFAULT true,
  velocity_limit_enabled BOOLEAN NOT NULL DEFAULT true,
  velocity_max_orders INTEGER NOT NULL DEFAULT 3,
  velocity_window_minutes INTEGER NOT NULL DEFAULT 15,
  duplicate_order_detection_enabled BOOLEAN NOT NULL DEFAULT true,
  duplicate_window_hours INTEGER NOT NULL DEFAULT 24,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.guard_settings (id, is_enabled) VALUES ('default', true) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.blocked_ips (
  id TEXT PRIMARY KEY,
  ip_address TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL DEFAULT 'Flagged by Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT DEFAULT 'Admin'
);
CREATE INDEX IF NOT EXISTS idx_blocked_ips_address ON public.blocked_ips (ip_address);

CREATE TABLE IF NOT EXISTS public.blocked_devices (
  id TEXT PRIMARY KEY,
  fingerprint_hash TEXT NOT NULL UNIQUE,
  device_info TEXT DEFAULT '',
  reason TEXT NOT NULL DEFAULT 'Flagged by Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT DEFAULT 'Admin'
);
CREATE INDEX IF NOT EXISTS idx_blocked_devices_hash ON public.blocked_devices (fingerprint_hash);

CREATE TABLE IF NOT EXISTS public.blocked_phones (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL DEFAULT 'Flagged by Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT DEFAULT 'Admin'
);
CREATE INDEX IF NOT EXISTS idx_blocked_phones_phone ON public.blocked_phones (phone);

CREATE TABLE IF NOT EXISTS public.fraud_logs (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  guard_type TEXT NOT NULL,
  action TEXT NOT NULL DEFAULT 'blocked',
  masked_phone TEXT,
  phone_hash TEXT,
  ip_hash TEXT,
  device_hash TEXT,
  reason TEXT NOT NULL,
  order_id TEXT,
  metadata JSONB DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_fraud_logs_created_at ON public.fraud_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fraud_logs_guard_type ON public.fraud_logs (guard_type);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS ip_address TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS device_fingerprint TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS fraud_risk JSONB DEFAULT '{"level":"low","flags":[]}'::jsonb;

ALTER TABLE public.guard_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_ips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_phones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fraud_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin Manage Guard Settings" ON public.guard_settings FOR ALL TO public USING ((select public.is_admin())) WITH CHECK ((select public.is_admin()));
CREATE POLICY "Admin Manage Blocked IPs" ON public.blocked_ips FOR ALL TO public USING ((select public.is_admin())) WITH CHECK ((select public.is_admin()));
CREATE POLICY "Admin Manage Blocked Devices" ON public.blocked_devices FOR ALL TO public USING ((select public.is_admin())) WITH CHECK ((select public.is_admin()));
CREATE POLICY "Admin Manage Blocked Phones" ON public.blocked_phones FOR ALL TO public USING ((select public.is_admin())) WITH CHECK ((select public.is_admin()));
CREATE POLICY "Admin Manage Fraud Logs" ON public.fraud_logs FOR ALL TO public USING ((select public.is_admin())) WITH CHECK ((select public.is_admin()));





-- ============================================================================
-- Migration 013: Schema Alignment, Missing Tables (007, 008, 009, 011), Brands & Customer Reset Tokens
-- Fixes:
--   1. [DB-02] Apply missing store_settings.about_page, contact_messages, expenses, sms_logs,
--              orders.updated_at, and orders.customer_notes
--   2. [DB-03] Create public.brands table and add reset_password_token / reset_password_expires to public.customers
-- ============================================================================

-- 1. Add missing columns to existing tables
ALTER TABLE public.store_settings ADD COLUMN IF NOT EXISTS about_page JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_notes TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS reset_password_token TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS reset_password_expires BIGINT;

-- 2. Contact Form Messages Table (Migration 008)
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'General Inquiry',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unread',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  replied_at TIMESTAMPTZ,
  admin_notes TEXT,
  is_deleted BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at ON public.contact_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_messages_status ON public.contact_messages(status);

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin Manage Contact Messages"
  ON public.contact_messages
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- 3. Business Expenses Table (Migration 009)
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
CREATE POLICY "Admin Manage Expenses"
  ON public.expenses
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- 4. SMS Delivery Logs Table (Migration 011)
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
CREATE POLICY "Admin Full Access SMS Logs"
  ON public.sms_logs
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- 5. Brands Table (Persistent Brand Directory)
CREATE TABLE IF NOT EXISTS public.brands (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  origin TEXT DEFAULT '',
  is_official BOOLEAN DEFAULT TRUE,
  logo_url TEXT,
  is_deleted BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_brands_name ON public.brands(name);

ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read Brands"
  ON public.brands
  FOR SELECT
  TO public
  USING ((is_deleted IS NOT TRUE) OR (select public.is_admin()));

CREATE POLICY "Admin Insert Brands"
  ON public.brands
  FOR INSERT
  TO public
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "Admin Update Brands"
  ON public.brands
  FOR UPDATE
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "Admin Delete Brands"
  ON public.brands
  FOR DELETE
  TO public
  USING ((select public.is_admin()));

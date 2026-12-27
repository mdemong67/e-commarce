-- ==========================================================
-- MIGRATION 001: Phase 1 Foundation (Staff, Roles, Activity Logs, Extended Settings)
-- Applied for UniqDrop Admin Panel Redesign
-- ==========================================================

-- 1. Create Staff Members Table
CREATE TABLE IF NOT EXISTS staff_members (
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

-- Index on staff email and role
CREATE INDEX IF NOT EXISTS idx_staff_email ON staff_members(email);
CREATE INDEX IF NOT EXISTS idx_staff_role ON staff_members(role);

-- 2. Create Activity Logs Table
CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  staff_id TEXT,
  staff_name TEXT NOT NULL,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  details JSONB DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index on activity logs for fast reverse chronological querying
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_module ON activity_logs(module);

-- 3. Extend Store Settings Table with Phase 1 fields
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS tagline TEXT;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS dark_logo_url TEXT;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS business_hours TEXT;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS currency_symbol TEXT DEFAULT '৳';
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS time_zone TEXT DEFAULT 'Asia/Dhaka';
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS default_language TEXT DEFAULT 'en';
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS maintenance_mode BOOLEAN DEFAULT false;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS feature_toggles JSONB DEFAULT '{}'::jsonb;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS checkout_settings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS appearance_settings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS seo_settings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS legal_policies JSONB DEFAULT '{}'::jsonb;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS notification_settings JSONB DEFAULT '{}'::jsonb;

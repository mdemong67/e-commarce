-- ============================================================================
-- Migration 015: Fake Order Guard & Fraud Prevention Engine (Phase 1)
-- Tables:
--   1. public.guard_settings (master toggles, auto-block IP on cancel, thresholds)
--   2. public.blocked_ips (IP address blacklist)
--   3. public.blocked_devices (Device/browser hardware fingerprint blacklist)
--   4. public.blocked_phones (Normalized BD phone blacklist)
--   5. public.fraud_logs (Audit log of blocked attempts & fail-safe executions)
-- Columns:
--   - public.orders: ip_address, device_fingerprint, fraud_risk
-- Security:
--   - Strict RLS on all tables: Admin-only access, completely locked to public/anon.
-- ============================================================================

-- 1. Create public.guard_settings table
CREATE TABLE IF NOT EXISTS public.guard_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  ip_block_enabled BOOLEAN NOT NULL DEFAULT true,
  auto_block_ip_on_cancel BOOLEAN NOT NULL DEFAULT false,
  phone_blacklist_enabled BOOLEAN NOT NULL DEFAULT true,
  fake_number_detection_enabled BOOLEAN NOT NULL DEFAULT true,
  device_fingerprint_block_enabled BOOLEAN NOT NULL DEFAULT true,
  velocity_limit_enabled BOOLEAN NOT NULL DEFAULT true,
  velocity_max_orders INTEGER NOT NULL DEFAULT 3 CHECK (velocity_max_orders >= 1 AND velocity_max_orders <= 100),
  velocity_window_minutes INTEGER NOT NULL DEFAULT 15 CHECK (velocity_window_minutes >= 1 AND velocity_window_minutes <= 1440),
  duplicate_order_detection_enabled BOOLEAN NOT NULL DEFAULT true,
  duplicate_window_hours INTEGER NOT NULL DEFAULT 24 CHECK (duplicate_window_hours >= 1 AND duplicate_window_hours <= 168),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed default guard settings row
INSERT INTO public.guard_settings (
  id,
  is_enabled,
  ip_block_enabled,
  auto_block_ip_on_cancel,
  phone_blacklist_enabled,
  fake_number_detection_enabled,
  device_fingerprint_block_enabled,
  velocity_limit_enabled,
  velocity_max_orders,
  velocity_window_minutes,
  duplicate_order_detection_enabled,
  duplicate_window_hours
) VALUES (
  'default',
  true,
  true,
  false,
  true,
  true,
  true,
  true,
  3,
  15,
  true,
  24
) ON CONFLICT (id) DO NOTHING;

-- 2. Create public.blocked_ips table
CREATE TABLE IF NOT EXISTS public.blocked_ips (
  id TEXT PRIMARY KEY,
  ip_address TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL DEFAULT 'Flagged by Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT DEFAULT 'Admin'
);

CREATE INDEX IF NOT EXISTS idx_blocked_ips_address ON public.blocked_ips (ip_address);
CREATE INDEX IF NOT EXISTS idx_blocked_ips_created_at ON public.blocked_ips (created_at DESC);

-- 3. Create public.blocked_devices table
CREATE TABLE IF NOT EXISTS public.blocked_devices (
  id TEXT PRIMARY KEY,
  fingerprint_hash TEXT NOT NULL UNIQUE,
  device_info TEXT DEFAULT '',
  reason TEXT NOT NULL DEFAULT 'Flagged by Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT DEFAULT 'Admin'
);

CREATE INDEX IF NOT EXISTS idx_blocked_devices_hash ON public.blocked_devices (fingerprint_hash);
CREATE INDEX IF NOT EXISTS idx_blocked_devices_created_at ON public.blocked_devices (created_at DESC);

-- 4. Create public.blocked_phones table
CREATE TABLE IF NOT EXISTS public.blocked_phones (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE, -- Normalized 11 digits: 01XXXXXXXXX
  reason TEXT NOT NULL DEFAULT 'Flagged by Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT DEFAULT 'Admin'
);

CREATE INDEX IF NOT EXISTS idx_blocked_phones_phone ON public.blocked_phones (phone);
CREATE INDEX IF NOT EXISTS idx_blocked_phones_created_at ON public.blocked_phones (created_at DESC);

-- 5. Create public.fraud_logs table
CREATE TABLE IF NOT EXISTS public.fraud_logs (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  guard_type TEXT NOT NULL, -- 'ip_block' | 'phone_blacklist' | 'fake_number' | 'device_block' | 'velocity_limit' | 'duplicate_order' | 'system_failsafe'
  action TEXT NOT NULL DEFAULT 'blocked', -- 'blocked' | 'needs_review'
  masked_phone TEXT, -- e.g. '017****5678'
  phone_hash TEXT,   -- SHA-256 hash of normalized phone
  ip_hash TEXT,      -- SHA-256 hash of client IP
  device_hash TEXT,  -- SHA-256 hash of device fingerprint
  reason TEXT NOT NULL,
  order_id TEXT,
  metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_fraud_logs_created_at ON public.fraud_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fraud_logs_guard_type ON public.fraud_logs (guard_type);
CREATE INDEX IF NOT EXISTS idx_fraud_logs_action ON public.fraud_logs (action);
CREATE INDEX IF NOT EXISTS idx_fraud_logs_phone_hash ON public.fraud_logs (phone_hash);
CREATE INDEX IF NOT EXISTS idx_fraud_logs_ip_hash ON public.fraud_logs (ip_hash);

-- 6. Add security columns to public.orders table
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS ip_address TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS device_fingerprint TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS fraud_risk JSONB DEFAULT '{"level":"low","flags":[]}'::jsonb;

-- 7. Enable Row Level Security (RLS) on all fraud guard tables
ALTER TABLE public.guard_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_ips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_phones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fraud_logs ENABLE ROW LEVEL SECURITY;

-- 8. Strict Admin-Only RLS Policies (Zero Public Access)
DROP POLICY IF EXISTS "Admin Manage Guard Settings" ON public.guard_settings;
CREATE POLICY "Admin Manage Guard Settings"
  ON public.guard_settings
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "Admin Manage Blocked IPs" ON public.blocked_ips;
CREATE POLICY "Admin Manage Blocked IPs"
  ON public.blocked_ips
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "Admin Manage Blocked Devices" ON public.blocked_devices;
CREATE POLICY "Admin Manage Blocked Devices"
  ON public.blocked_devices
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "Admin Manage Blocked Phones" ON public.blocked_phones;
CREATE POLICY "Admin Manage Blocked Phones"
  ON public.blocked_phones
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "Admin Manage Fraud Logs" ON public.fraud_logs;
CREATE POLICY "Admin Manage Fraud Logs"
  ON public.fraud_logs
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

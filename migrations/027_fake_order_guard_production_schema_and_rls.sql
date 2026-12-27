-- Migration 027: Fake Order Guard Production Schema, Data Migration & RLS Hardening
-- Fixes FG-05 (missing dedicated tables & orders fraud columns) and FG-14 (anon grants & modern RBAC RLS).

-- 1. Dedicated Guard Settings Table (Single-row configuration)
CREATE TABLE IF NOT EXISTS public.guard_settings (
  id TEXT PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  ip_block_enabled BOOLEAN NOT NULL DEFAULT true,
  auto_block_ip_on_cancel BOOLEAN NOT NULL DEFAULT false,
  phone_blacklist_enabled BOOLEAN NOT NULL DEFAULT true,
  fake_number_detection_enabled BOOLEAN NOT NULL DEFAULT true,
  device_fingerprint_block_enabled BOOLEAN NOT NULL DEFAULT true,
  velocity_limit_enabled BOOLEAN NOT NULL DEFAULT true,
  velocity_max_orders INTEGER NOT NULL DEFAULT 3 CHECK (velocity_max_orders BETWEEN 1 AND 100),
  velocity_window_minutes INTEGER NOT NULL DEFAULT 15 CHECK (velocity_window_minutes BETWEEN 1 AND 1440),
  duplicate_order_detection_enabled BOOLEAN NOT NULL DEFAULT true,
  duplicate_window_hours INTEGER NOT NULL DEFAULT 24 CHECK (duplicate_window_hours BETWEEN 1 AND 720),
  customer_history_check_enabled BOOLEAN NOT NULL DEFAULT true,
  customer_history_threshold INTEGER NOT NULL DEFAULT 2 CHECK (customer_history_threshold BETWEEN 1 AND 50),
  customer_history_action TEXT NOT NULL DEFAULT 'needs_review' CHECK (customer_history_action IN ('needs_review', 'require_advance', 'block')),
  cod_limit_for_new_customers_enabled BOOLEAN NOT NULL DEFAULT true,
  max_cod_amount_for_new_customers INTEGER NOT NULL DEFAULT 2000 CHECK (max_cod_amount_for_new_customers BETWEEN 100 AND 1000000),
  cod_limit_action TEXT NOT NULL DEFAULT 'needs_review' CHECK (cod_limit_action IN ('needs_review', 'require_advance', 'block')),
  telegram_alerts_enabled BOOLEAN NOT NULL DEFAULT true,
  telegram_bot_token TEXT NOT NULL DEFAULT '',
  telegram_chat_id TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Blocked IP Addresses Table
CREATE TABLE IF NOT EXISTS public.blocked_ips (
  id TEXT PRIMARY KEY,
  ip_address TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL DEFAULT 'Flagged by Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT NOT NULL DEFAULT 'Admin'
);

CREATE INDEX IF NOT EXISTS idx_blocked_ips_created_at ON public.blocked_ips (created_at DESC);

-- 3. Blocked Device Fingerprints Table
CREATE TABLE IF NOT EXISTS public.blocked_devices (
  id TEXT PRIMARY KEY,
  fingerprint_hash TEXT NOT NULL UNIQUE,
  device_info TEXT DEFAULT '',
  reason TEXT NOT NULL DEFAULT 'Flagged by Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT NOT NULL DEFAULT 'Admin'
);

CREATE INDEX IF NOT EXISTS idx_blocked_devices_created_at ON public.blocked_devices (created_at DESC);

-- 4. Blocked Phone Numbers Table
CREATE TABLE IF NOT EXISTS public.blocked_phones (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL DEFAULT 'Flagged by Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT NOT NULL DEFAULT 'Admin'
);

CREATE INDEX IF NOT EXISTS idx_blocked_phones_created_at ON public.blocked_phones (created_at DESC);

-- 5. Fraud Audit Logs Table
CREATE TABLE IF NOT EXISTS public.fraud_logs (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  guard_type TEXT NOT NULL,
  action TEXT NOT NULL DEFAULT 'blocked' CHECK (action IN ('blocked', 'needs_review')),
  masked_phone TEXT,
  phone_hash TEXT,
  ip_hash TEXT,
  device_hash TEXT,
  reason TEXT NOT NULL,
  order_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_fraud_logs_created_at ON public.fraud_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fraud_logs_guard_type_action ON public.fraud_logs (guard_type, action);

-- 6. Extend public.orders with fraud metadata columns & supporting indexes
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS ip_address TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS device_fingerprint TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS is_flagged_fraud BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_orders_ip_created_at ON public.orders (ip_address, created_at DESC) WHERE ip_address IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_customer_phone_status ON public.orders (customer_phone, order_status);
CREATE INDEX IF NOT EXISTS idx_orders_is_flagged_fraud ON public.orders (is_flagged_fraud) WHERE is_flagged_fraud = true;

-- 7. Migrate existing guard data from store_settings.feature_toggles & blocked_customers into dedicated tables
-- Note: Any unencrypted plaintext telegram_bot_token is intentionally cleared so rotated encrypted tokens are stored safely.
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
  duplicate_window_hours,
  customer_history_check_enabled,
  customer_history_threshold,
  customer_history_action,
  cod_limit_for_new_customers_enabled,
  max_cod_amount_for_new_customers,
  cod_limit_action,
  telegram_alerts_enabled,
  telegram_bot_token,
  telegram_chat_id,
  updated_at
)
SELECT
  'default',
  COALESCE((gs->>'isEnabled')::boolean, true),
  COALESCE((gs->>'ipBlockEnabled')::boolean, true),
  COALESCE((gs->>'autoBlockIpOnCancel')::boolean, false),
  COALESCE((gs->>'phoneBlacklistEnabled')::boolean, true),
  COALESCE((gs->>'fakeNumberDetectionEnabled')::boolean, true),
  COALESCE((gs->>'deviceFingerprintBlockEnabled')::boolean, true),
  COALESCE((gs->>'velocityLimitEnabled')::boolean, true),
  LEAST(100, GREATEST(1, COALESCE((gs->>'velocityMaxOrders')::integer, 3))),
  LEAST(1440, GREATEST(1, COALESCE((gs->>'velocityWindowMinutes')::integer, 15))),
  COALESCE((gs->>'duplicateOrderDetectionEnabled')::boolean, true),
  LEAST(720, GREATEST(1, COALESCE((gs->>'duplicateWindowHours')::integer, 24))),
  COALESCE((gs->>'customerHistoryCheckEnabled')::boolean, true),
  LEAST(50, GREATEST(1, COALESCE((gs->>'customerHistoryThreshold')::integer, 2))),
  CASE WHEN gs->>'customerHistoryAction' IN ('needs_review', 'require_advance', 'block') THEN gs->>'customerHistoryAction' ELSE 'needs_review' END,
  COALESCE((gs->>'codLimitForNewCustomersEnabled')::boolean, true),
  LEAST(1000000, GREATEST(100, COALESCE((gs->>'maxCodAmountForNewCustomers')::integer, 2000))),
  CASE WHEN gs->>'codLimitAction' IN ('needs_review', 'require_advance', 'block') THEN gs->>'codLimitAction' ELSE 'needs_review' END,
  COALESCE((gs->>'telegramAlertsEnabled')::boolean, true),
  CASE WHEN COALESCE(gs->>'telegramBotToken', '') LIKE 'enc:%' THEN gs->>'telegramBotToken' ELSE '' END,
  COALESCE(gs->>'telegramChatId', ''),
  now()
FROM (
  SELECT COALESCE(feature_toggles->'guardSettings', '{}'::jsonb) AS gs
  FROM public.store_settings
  WHERE id = 1
) src
ON CONFLICT (id) DO NOTHING;

-- Ensure default row exists even if store_settings row 1 did not exist
INSERT INTO public.guard_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

-- Migrate blocked_ips from store_settings.feature_toggles
INSERT INTO public.blocked_ips (id, ip_address, reason, created_at, created_by)
SELECT
  COALESCE(NULLIF(elem->>'id', ''), 'blk-ip-mig-' || md5(elem->>'ipAddress')),
  trim(elem->>'ipAddress'),
  COALESCE(NULLIF(elem->>'reason', ''), 'Flagged by Admin'),
  COALESCE((elem->>'createdAt')::timestamptz, now()),
  COALESCE(NULLIF(elem->>'createdBy', ''), 'Admin')
FROM public.store_settings s,
  LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(s.feature_toggles->'blockedIps') = 'array' THEN s.feature_toggles->'blockedIps' ELSE '[]'::jsonb END
  ) elem
WHERE s.id = 1
  AND COALESCE(trim(elem->>'ipAddress'), '') <> ''
ON CONFLICT (ip_address) DO NOTHING;

-- Migrate blocked_devices from store_settings.feature_toggles
INSERT INTO public.blocked_devices (id, fingerprint_hash, device_info, reason, created_at, created_by)
SELECT
  COALESCE(NULLIF(elem->>'id', ''), 'blk-dev-mig-' || md5(elem->>'fingerprintHash')),
  trim(elem->>'fingerprintHash'),
  COALESCE(elem->>'deviceInfo', ''),
  COALESCE(NULLIF(elem->>'reason', ''), 'Flagged by Admin'),
  COALESCE((elem->>'createdAt')::timestamptz, now()),
  COALESCE(NULLIF(elem->>'createdBy', ''), 'Admin')
FROM public.store_settings s,
  LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(s.feature_toggles->'blockedDevices') = 'array' THEN s.feature_toggles->'blockedDevices' ELSE '[]'::jsonb END
  ) elem
WHERE s.id = 1
  AND COALESCE(trim(elem->>'fingerprintHash'), '') <> ''
ON CONFLICT (fingerprint_hash) DO NOTHING;

-- Migrate blocked_phones from legacy blocked_customers and store_settings.feature_toggles
INSERT INTO public.blocked_phones (id, phone, reason, created_at, created_by)
SELECT
  id,
  phone,
  COALESCE(NULLIF(reason, ''), 'Flagged by Admin'),
  COALESCE(created_at, now()),
  COALESCE(NULLIF(blocked_by, ''), 'Admin')
FROM public.blocked_customers
WHERE COALESCE(trim(phone), '') <> ''
ON CONFLICT (phone) DO NOTHING;

INSERT INTO public.blocked_phones (id, phone, reason, created_at, created_by)
SELECT
  COALESCE(NULLIF(elem->>'id', ''), 'blk-ph-mig-' || md5(elem->>'phone')),
  trim(elem->>'phone'),
  COALESCE(NULLIF(elem->>'reason', ''), 'Flagged by Admin'),
  COALESCE((elem->>'createdAt')::timestamptz, now()),
  COALESCE(NULLIF(elem->>'createdBy', ''), 'Admin')
FROM public.store_settings s,
  LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(s.feature_toggles->'blockedPhones') = 'array' THEN s.feature_toggles->'blockedPhones' ELSE '[]'::jsonb END
  ) elem
WHERE s.id = 1
  AND COALESCE(trim(elem->>'phone'), '') <> ''
ON CONFLICT (phone) DO NOTHING;

-- Migrate fraud_logs from store_settings.feature_toggles
INSERT INTO public.fraud_logs (id, created_at, guard_type, action, masked_phone, phone_hash, ip_hash, device_hash, reason, order_id, metadata)
SELECT
  COALESCE(NULLIF(elem->>'id', ''), 'fl-mig-' || md5(elem::text)),
  COALESCE((elem->>'createdAt')::timestamptz, now()),
  COALESCE(NULLIF(elem->>'guardType', ''), 'system_failsafe'),
  CASE WHEN elem->>'action' IN ('blocked', 'needs_review') THEN elem->>'action' ELSE 'blocked' END,
  elem->>'maskedPhone',
  elem->>'phoneHash',
  elem->>'ipHash',
  elem->>'deviceHash',
  COALESCE(NULLIF(elem->>'reason', ''), 'Fraud Guard Triggered'),
  elem->>'orderId',
  COALESCE(elem->'metadata', '{}'::jsonb)
FROM public.store_settings s,
  LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(s.feature_toggles->'fraudLogs') = 'array' THEN s.feature_toggles->'fraudLogs' ELSE '[]'::jsonb END
  ) elem
WHERE s.id = 1
ON CONFLICT (id) DO NOTHING;

-- Strip guard secrets, blocklists, and fraud logs out of store_settings.feature_toggles
UPDATE public.store_settings
SET feature_toggles = feature_toggles - 'guardSettings' - 'blockedIps' - 'blockedDevices' - 'blockedPhones' - 'fraudLogs'
WHERE id = 1
  AND feature_toggles IS NOT NULL;

-- 8. Privilege Revocation & Strict RLS Hardening (All 6 Guard Tables)
REVOKE ALL ON TABLE public.guard_settings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.blocked_ips FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.blocked_devices FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.blocked_phones FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.fraud_logs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.blocked_customers FROM PUBLIC, anon, authenticated;

ALTER TABLE public.guard_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guard_settings FORCE ROW LEVEL SECURITY;

ALTER TABLE public.blocked_ips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_ips FORCE ROW LEVEL SECURITY;

ALTER TABLE public.blocked_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_devices FORCE ROW LEVEL SECURITY;

ALTER TABLE public.blocked_phones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_phones FORCE ROW LEVEL SECURITY;

ALTER TABLE public.fraud_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fraud_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.blocked_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_customers FORCE ROW LEVEL SECURITY;

-- Modern RBAC RLS Policies (initPlan pattern with private.has_staff_permission)
DROP POLICY IF EXISTS "Admin select guard_settings" ON public.guard_settings;
DROP POLICY IF EXISTS "Admin modify guard_settings" ON public.guard_settings;
CREATE POLICY "Admin select guard_settings" ON public.guard_settings
  FOR SELECT TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'view'::text)));
CREATE POLICY "Admin modify guard_settings" ON public.guard_settings
  FOR ALL TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)))
  WITH CHECK ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)));

DROP POLICY IF EXISTS "Admin select blocked_ips" ON public.blocked_ips;
DROP POLICY IF EXISTS "Admin modify blocked_ips" ON public.blocked_ips;
CREATE POLICY "Admin select blocked_ips" ON public.blocked_ips
  FOR SELECT TO authenticated
  USING (
    (SELECT private.has_staff_permission('site_settings'::text, 'view'::text))
    OR (SELECT private.has_staff_permission('orders'::text, 'view'::text))
  );
CREATE POLICY "Admin modify blocked_ips" ON public.blocked_ips
  FOR ALL TO authenticated
  USING (
    (SELECT private.has_staff_permission('site_settings'::text, 'edit'::text))
    OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
  )
  WITH CHECK (
    (SELECT private.has_staff_permission('site_settings'::text, 'edit'::text))
    OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
  );

DROP POLICY IF EXISTS "Admin select blocked_devices" ON public.blocked_devices;
DROP POLICY IF EXISTS "Admin modify blocked_devices" ON public.blocked_devices;
CREATE POLICY "Admin select blocked_devices" ON public.blocked_devices
  FOR SELECT TO authenticated
  USING (
    (SELECT private.has_staff_permission('site_settings'::text, 'view'::text))
    OR (SELECT private.has_staff_permission('orders'::text, 'view'::text))
  );
CREATE POLICY "Admin modify blocked_devices" ON public.blocked_devices
  FOR ALL TO authenticated
  USING (
    (SELECT private.has_staff_permission('site_settings'::text, 'edit'::text))
    OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
  )
  WITH CHECK (
    (SELECT private.has_staff_permission('site_settings'::text, 'edit'::text))
    OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
  );

DROP POLICY IF EXISTS "Admin select blocked_phones" ON public.blocked_phones;
DROP POLICY IF EXISTS "Admin modify blocked_phones" ON public.blocked_phones;
CREATE POLICY "Admin select blocked_phones" ON public.blocked_phones
  FOR SELECT TO authenticated
  USING (
    (SELECT private.has_staff_permission('site_settings'::text, 'view'::text))
    OR (SELECT private.has_staff_permission('orders'::text, 'view'::text))
    OR (SELECT private.has_staff_permission('customers'::text, 'view'::text))
  );
CREATE POLICY "Admin modify blocked_phones" ON public.blocked_phones
  FOR ALL TO authenticated
  USING (
    (SELECT private.has_staff_permission('site_settings'::text, 'edit'::text))
    OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
    OR (SELECT private.has_staff_permission('customers'::text, 'edit'::text))
  )
  WITH CHECK (
    (SELECT private.has_staff_permission('site_settings'::text, 'edit'::text))
    OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
    OR (SELECT private.has_staff_permission('customers'::text, 'edit'::text))
  );

DROP POLICY IF EXISTS "Admin select fraud_logs" ON public.fraud_logs;
DROP POLICY IF EXISTS "Admin delete fraud_logs" ON public.fraud_logs;
CREATE POLICY "Admin select fraud_logs" ON public.fraud_logs
  FOR SELECT TO authenticated
  USING (
    (SELECT private.has_staff_permission('site_settings'::text, 'view'::text))
    OR (SELECT private.has_staff_permission('orders'::text, 'view'::text))
  );
CREATE POLICY "Admin delete fraud_logs" ON public.fraud_logs
  FOR DELETE TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'delete'::text)));

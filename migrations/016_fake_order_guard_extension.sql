-- ============================================================================
-- Migration 016: Fake Order Guard Extension
-- Features:
--   1. Customer History Check (Threshold of past cancelled/returned orders)
--   2. COD Limit for New Customers (Max COD amount for 0-delivered customers)
--   3. Needs Review + Real-time Telegram Alert (bot token + chat ID)
-- ============================================================================

-- 1. Extend public.guard_settings with new feature columns
ALTER TABLE public.guard_settings
  ADD COLUMN IF NOT EXISTS customer_history_check_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS customer_history_threshold INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS customer_history_action TEXT NOT NULL DEFAULT 'needs_review',
  ADD COLUMN IF NOT EXISTS cod_limit_for_new_customers_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS max_cod_amount_for_new_customers NUMERIC NOT NULL DEFAULT 2000,
  ADD COLUMN IF NOT EXISTS cod_limit_action TEXT NOT NULL DEFAULT 'needs_review',
  ADD COLUMN IF NOT EXISTS telegram_alerts_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS telegram_bot_token TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT DEFAULT '';

-- 2. Update default settings record if present
UPDATE public.guard_settings
SET
  customer_history_check_enabled = COALESCE(customer_history_check_enabled, true),
  customer_history_threshold = COALESCE(customer_history_threshold, 2),
  customer_history_action = COALESCE(customer_history_action, 'needs_review'),
  cod_limit_for_new_customers_enabled = COALESCE(cod_limit_for_new_customers_enabled, true),
  max_cod_amount_for_new_customers = COALESCE(max_cod_amount_for_new_customers, 2000),
  cod_limit_action = COALESCE(cod_limit_action, 'needs_review'),
  telegram_alerts_enabled = COALESCE(telegram_alerts_enabled, true),
  telegram_bot_token = COALESCE(telegram_bot_token, ''),
  telegram_chat_id = COALESCE(telegram_chat_id, '')
WHERE id = 'default';

-- 3. Ensure index on orders customer_phone for rapid customer history & returning customer lookups
CREATE INDEX IF NOT EXISTS idx_orders_customer_phone_status ON public.orders (customer_phone, order_status);

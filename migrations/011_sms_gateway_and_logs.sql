-- Migration 011: SMS Gateway Integration & Delivery Logs Audit Trail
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

-- Essential composite & individual indexes for ultra-fast query performance
CREATE INDEX IF NOT EXISTS idx_sms_logs_order_id ON public.sms_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_sms_logs_status ON public.sms_logs(status);
CREATE INDEX IF NOT EXISTS idx_sms_logs_created_at ON public.sms_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sms_logs_phone ON public.sms_logs(phone);

-- Row Level Security (RLS) Policy
ALTER TABLE public.sms_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin Full Access SMS Logs" ON public.sms_logs;
CREATE POLICY "Admin Full Access SMS Logs" ON public.sms_logs FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

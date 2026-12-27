-- ==========================================================
-- MIGRATION 003: Phase 3 Orders
-- Advanced Order Management, Courier Info, Abandoned Checkouts & Fraud Blacklist
-- ==========================================================

-- 1. Extend Orders Table with Courier Info, Reasons & Fraud Flags
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier JSONB DEFAULT '{}'::jsonb;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancel_reason TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS return_reason TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS refund_reason TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS fraud_risk JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer_phone ON orders(customer_phone);

-- 2. Create Abandoned / Incomplete Checkouts Table
CREATE TABLE IF NOT EXISTS abandoned_checkouts (
  id TEXT PRIMARY KEY,
  customer_name TEXT,
  customer_phone TEXT NOT NULL,
  customer_email TEXT,
  shipping_address JSONB DEFAULT '{}'::jsonb,
  items JSONB DEFAULT '[]'::jsonb,
  subtotal NUMERIC(10, 2) DEFAULT 0,
  discount_amount NUMERIC(10, 2) DEFAULT 0,
  total_amount NUMERIC(10, 2) DEFAULT 0,
  delivery_location TEXT DEFAULT 'Inside Dhaka',
  status TEXT DEFAULT 'Abandoned', -- 'Abandoned' | 'Contacted' | 'Converted' | 'Dismissed'
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_abandoned_phone ON abandoned_checkouts(customer_phone);
CREATE INDEX IF NOT EXISTS idx_abandoned_status ON abandoned_checkouts(status);
CREATE INDEX IF NOT EXISTS idx_abandoned_created ON abandoned_checkouts(created_at DESC);

-- 3. Create Blocked Customers / Fraud Blacklist Table
CREATE TABLE IF NOT EXISTS blocked_customers (
  id TEXT PRIMARY KEY,
  phone TEXT UNIQUE NOT NULL,
  name TEXT,
  reason TEXT NOT NULL,
  blocked_by TEXT DEFAULT 'Admin',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_blocked_phone ON blocked_customers(phone);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE abandoned_checkouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocked_customers ENABLE ROW LEVEL SECURITY;

-- 5. Policies
CREATE POLICY "Public insert abandoned_checkouts" ON abandoned_checkouts FOR INSERT WITH CHECK (true);
CREATE POLICY "Admin full access abandoned_checkouts" ON abandoned_checkouts FOR ALL USING (true);
CREATE POLICY "Admin full access blocked_customers" ON blocked_customers FOR ALL USING (true);

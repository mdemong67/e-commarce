-- Migration 004: Phase 4 - Money and Delivery (Payments and Couriers)
-- Adds columns to store_settings and creates courier_consignments and payment_transactions

-- 1. Add jsonb settings columns to store_settings
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS payment_settings jsonb DEFAULT '{}'::jsonb;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS courier_settings jsonb DEFAULT '{}'::jsonb;

-- 2. Create courier_consignments table
CREATE TABLE IF NOT EXISTS courier_consignments (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  courier_name text NOT NULL,
  consignment_id text,
  tracking_code text,
  tracking_url text,
  cod_amount numeric(12,2) DEFAULT 0,
  delivery_charge numeric(12,2) DEFAULT 0,
  courier_status text DEFAULT 'Created',
  settlement_status text DEFAULT 'Unsettled',
  settled_at timestamptz,
  recipient_name text,
  recipient_phone text,
  recipient_address text,
  district text,
  note text,
  created_at timestamptz DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz DEFAULT timezone('utc'::text, now())
);

-- Indexes for courier_consignments
CREATE INDEX IF NOT EXISTS idx_courier_consignments_order_id ON courier_consignments(order_id);
CREATE INDEX IF NOT EXISTS idx_courier_consignments_courier_name ON courier_consignments(courier_name);
CREATE INDEX IF NOT EXISTS idx_courier_consignments_tracking_code ON courier_consignments(tracking_code);
CREATE INDEX IF NOT EXISTS idx_courier_consignments_courier_status ON courier_consignments(courier_status);
CREATE INDEX IF NOT EXISTS idx_courier_consignments_settlement_status ON courier_consignments(settlement_status);

-- 3. Create payment_transactions table
CREATE TABLE IF NOT EXISTS payment_transactions (
  id text PRIMARY KEY,
  order_id text NOT NULL,
  customer_name text,
  customer_phone text,
  payment_method text NOT NULL,
  amount numeric(12,2) NOT NULL,
  trx_id text,
  sender_number text,
  status text DEFAULT 'Pending',
  verified_by text,
  verified_at timestamptz,
  gateway_reference text,
  refund_amount numeric(12,2) DEFAULT 0,
  refund_reason text,
  refunded_at timestamptz,
  notes text,
  created_at timestamptz DEFAULT timezone('utc'::text, now())
);

-- Indexes for payment_transactions
CREATE INDEX IF NOT EXISTS idx_payment_transactions_order_id ON payment_transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_trx_id ON payment_transactions(trx_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_status ON payment_transactions(status);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_payment_method ON payment_transactions(payment_method);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_customer_phone ON payment_transactions(customer_phone);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE courier_consignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies: allow public read/insert for customer checkout flow and service role full access
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'courier_consignments' AND policyname = 'Allow all access to courier_consignments'
  ) THEN
    CREATE POLICY "Allow all access to courier_consignments" ON courier_consignments FOR ALL USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'payment_transactions' AND policyname = 'Allow all access to payment_transactions'
  ) THEN
    CREATE POLICY "Allow all access to payment_transactions" ON payment_transactions FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

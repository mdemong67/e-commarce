-- ==========================================================
-- MIGRATION 005: Phase 5 Growth
-- Coupons, Offers, Reviews, Pixels, Marketing & Recovery
-- ==========================================================

-- 1. Extend store_settings table with Growth modules
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS tracking_settings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS marketing_settings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS auto_offers JSONB DEFAULT '[]'::jsonb;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS flash_sales JSONB DEFAULT '[]'::jsonb;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS review_settings JSONB DEFAULT '{"autoApprove": false, "requireVerifiedPurchase": false, "profanityFilterEnabled": true}'::jsonb;

-- 2. Extend coupons table with advanced targeting and limits
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS start_date DATE;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS per_customer_limit INTEGER DEFAULT 1;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS first_order_only BOOLEAN DEFAULT FALSE;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS applicable_category_ids TEXT[] DEFAULT '{}';
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS applicable_product_ids TEXT[] DEFAULT '{}';
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS exclude_sale_items BOOLEAN DEFAULT FALSE;

-- 3. Extend reviews table with customer details, photos, and merchant reply
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS user_phone TEXT;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS user_email TEXT;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS photos TEXT[] DEFAULT '{}';
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS shop_reply TEXT;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ;

-- 4. Create Newsletter Subscribers Table
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    source TEXT DEFAULT 'Storefront',
    is_active BOOLEAN DEFAULT TRUE,
    subscribed_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscribers_email ON newsletter_subscribers(email);

-- Enable RLS
ALTER TABLE newsletter_subscribers ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'newsletter_subscribers' AND policyname = 'Public insert subscribers'
    ) THEN
        CREATE POLICY "Public insert subscribers" ON newsletter_subscribers FOR INSERT WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'newsletter_subscribers' AND policyname = 'Allow all access to subscribers'
    ) THEN
        CREATE POLICY "Allow all access to subscribers" ON newsletter_subscribers FOR ALL USING (true);
    END IF;
END $$;

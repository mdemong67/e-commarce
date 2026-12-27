-- Migration 038: About Us Page Redesign Schema Upgrade & Integrity Hardening
-- Ensures store_settings.about_page is always a non-null JSONB object,
-- upgrades existing legacy About Us data to the redesigned 7-section structure
-- while preserving uploaded media URLs and custom Hero copy, and mirrors the
-- canonical payload into appearance_settings->'aboutPage' and legal_policies->'aboutPage'.

-- 1. Ensure column exists with JSONB object default
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS about_page JSONB DEFAULT '{}'::jsonb;

-- 2. Normalize NULL or non-object values before upgrading & constraining
UPDATE public.store_settings
SET about_page = '{}'::jsonb,
    updated_at = now()
WHERE about_page IS NULL
   OR jsonb_typeof(about_page) <> 'object';

-- 3. Upgrade singleton row (id = 1) with redesigned About Page sections
--    Preserves existing Cloudinary heroImage, storyImage, promiseIcon & custom hero copy.
DO $$
DECLARE
  existing_about jsonb;
  upgraded_about jsonb;
BEGIN
  SELECT COALESCE(about_page, '{}'::jsonb)
  INTO existing_about
  FROM public.store_settings
  WHERE id = 1;

  IF existing_about IS NULL THEN
    RETURN;
  END IF;

  upgraded_about := jsonb_build_object(
    'sections', COALESCE(
      CASE WHEN jsonb_typeof(existing_about->'sections') = 'object' THEN existing_about->'sections' END,
      jsonb_build_object(
        'hero', true,
        'trustBar', true,
        'story', true,
        'whyChoose', true,
        'steps', true,
        'promise', true,
        'cta', true
      )
    ),

    'heroBadge', COALESCE(NULLIF(btrim(existing_about->>'heroBadge'), ''), 'ABOUT UNIQDROP'),
    'heroTitle', COALESCE(NULLIF(btrim(existing_about->>'heroTitle'), ''), 'Find What''s Different.'),
    'heroHighlightText', COALESCE(NULLIF(btrim(existing_about->>'heroHighlightText'), ''), 'Love What''s Yours.'),
    'heroSubtitle', COALESCE(
      NULLIF(btrim(existing_about->>'heroSubtitle'), ''),
      'UniqDrop is a home for trending gadgets, smart devices, gifts and home decor. Carefully picked, simply delivered.'
    ),
    'heroBtnText', COALESCE(NULLIF(btrim(existing_about->>'heroBtnText'), ''), 'Explore Our Products'),
    'heroImage', COALESCE(btrim(existing_about->>'heroImage'), ''),

    'trustItems', COALESCE(
      CASE WHEN jsonb_typeof(existing_about->'trustItems') = 'array' THEN existing_about->'trustItems' END,
      jsonb_build_array(
        jsonb_build_object('id', 'trust-1', 'icon', 'truck', 'label', 'Nationwide Delivery'),
        jsonb_build_object('id', 'trust-2', 'icon', 'cash', 'label', 'Cash on Delivery'),
        jsonb_build_object('id', 'trust-3', 'icon', 'shield', 'label', 'bKash & Nagad Accepted'),
        jsonb_build_object('id', 'trust-4', 'icon', 'support', 'label', 'Easy Support')
      )
    ),

    'storyBadge', 'Our Story',
    'storyTitle', COALESCE(NULLIF(btrim(existing_about->>'storyTitle'), ''), 'A Little Different. A Lot More'),
    'storyHighlightText', COALESCE(NULLIF(btrim(existing_about->>'storyHighlightText'), ''), 'Unique.'),
    'storyParagraph', CASE
      WHEN btrim(COALESCE(existing_about->>'storyParagraph', '')) = ''
        OR existing_about->>'storyParagraph' LIKE 'UniqDrop is an online shopping destination for discovering unique products%'
      THEN 'UniqDrop began with one simple idea: life feels better with a few unique things around you. There are plenty of products out there, but the good ones are hard to find. So we find them for you, from smart gadgets to thoughtful gifts and home decor.'
      ELSE btrim(existing_about->>'storyParagraph')
    END,
    'storyImage', COALESCE(btrim(existing_about->>'storyImage'), ''),
    'storyStats', COALESCE(
      CASE WHEN jsonb_typeof(existing_about->'storyStats') = 'array' THEN existing_about->'storyStats' END,
      jsonb_build_array(
        jsonb_build_object('id', 'stat-1', 'value', '100+', 'label', 'Products'),
        jsonb_build_object('id', 'stat-2', 'value', '1,000+', 'label', 'Happy Customers'),
        jsonb_build_object('id', 'stat-3', 'value', '64', 'label', 'Districts Covered')
      )
    ),

    'whyChooseBadge', COALESCE(NULLIF(btrim(existing_about->>'whyChooseBadge'), ''), 'Why UniqDrop'),
    'whyChooseTitle', COALESCE(NULLIF(btrim(existing_about->>'whyChooseTitle'), ''), 'Why Choose'),
    'whyChooseHighlightText', COALESCE(NULLIF(btrim(existing_about->>'whyChooseHighlightText'), ''), 'UniqDrop?'),
    'features', CASE
      WHEN jsonb_typeof(existing_about->'features') = 'array'
        AND jsonb_array_length(existing_about->'features') >= 4
      THEN existing_about->'features'
      ELSE jsonb_build_array(
        jsonb_build_object('id', 'feat-1', 'icon', 'shield', 'title', 'Quality Checked', 'subtitle', 'Every product is checked before it reaches you.'),
        jsonb_build_object('id', 'feat-2', 'icon', 'diamond', 'title', 'Unique Finds', 'subtitle', 'Fresh, trending items you won''t find everywhere.'),
        jsonb_build_object('id', 'feat-3', 'icon', 'truck', 'title', 'Nationwide Delivery', 'subtitle', 'Reliable delivery to every corner of Bangladesh.'),
        jsonb_build_object('id', 'feat-4', 'icon', 'support', 'title', 'Easy Support', 'subtitle', 'Questions or problems? We''re just a message away.')
      )
    END,

    'stepsBadge', COALESCE(NULLIF(btrim(existing_about->>'stepsBadge'), ''), 'How It Works'),
    'stepsTitle', COALESCE(NULLIF(btrim(existing_about->>'stepsTitle'), ''), 'Three simple steps.'),
    'steps', COALESCE(
      CASE WHEN jsonb_typeof(existing_about->'steps') = 'array' THEN existing_about->'steps' END,
      jsonb_build_array(
        jsonb_build_object('id', 'step-1', 'title', 'Choose', 'subtitle', 'Find something you love.'),
        jsonb_build_object('id', 'step-2', 'title', 'Order', 'subtitle', 'Checkout in a few taps.'),
        jsonb_build_object('id', 'step-3', 'title', 'Receive', 'subtitle', 'We deliver to your door.')
      )
    ),

    'promiseBadge', COALESCE(NULLIF(btrim(existing_about->>'promiseBadge'), ''), 'Our Promise'),
    'promiseTitle', COALESCE(NULLIF(btrim(existing_about->>'promiseTitle'), ''), 'Shopping You Can Feel Good About.'),
    'promiseDescription', CASE
      WHEN btrim(COALESCE(existing_about->>'promiseDescription', '')) = ''
        OR existing_about->>'promiseDescription' LIKE 'From product selection to delivery, we aim to make every step%'
      THEN 'From choosing a product to opening your parcel, we keep every step simple, honest and reliable. If you ever need help, we''re just a message away.'
      ELSE btrim(existing_about->>'promiseDescription')
    END,
    'promiseItems', CASE
      WHEN jsonb_typeof(existing_about->'promiseItems') = 'array'
        AND existing_about->'promiseItems' <> '["Carefully Selected Products","Competitive Prices","Cash on Delivery"]'::jsonb
      THEN existing_about->'promiseItems'
      ELSE jsonb_build_array(
        'Carefully Selected Products',
        'Fair & Honest Prices',
        'Cash on Delivery'
      )
    END,
    'promiseIcon', COALESCE(btrim(existing_about->>'promiseIcon'), ''),

    'ctaTitle', CASE
      WHEN btrim(COALESCE(existing_about->>'ctaTitle', '')) = ''
        OR existing_about->>'ctaTitle' = 'Ready to Discover Something Unique?'
      THEN 'Ready to find something unique?'
      ELSE btrim(existing_about->>'ctaTitle')
    END,
    'ctaSubtitle', CASE
      WHEN btrim(COALESCE(existing_about->>'ctaSubtitle', '')) = ''
        OR existing_about->>'ctaSubtitle' = 'Explore our collection and find something you''ll love.'
      THEN 'Explore our latest gadgets, gifts and home decor.'
      ELSE btrim(existing_about->>'ctaSubtitle')
    END,
    'ctaBtnText', CASE
      WHEN btrim(COALESCE(existing_about->>'ctaBtnText', '')) = ''
        OR existing_about->>'ctaBtnText' = 'Start Shopping'
      THEN 'Start Exploring'
      ELSE btrim(existing_about->>'ctaBtnText')
    END
  );

  UPDATE public.store_settings
  SET
    about_page = upgraded_about,
    appearance_settings = jsonb_set(
      COALESCE(CASE WHEN jsonb_typeof(appearance_settings) = 'object' THEN appearance_settings END, '{}'::jsonb),
      '{aboutPage}',
      upgraded_about,
      true
    ),
    legal_policies = jsonb_set(
      COALESCE(CASE WHEN jsonb_typeof(legal_policies) = 'object' THEN legal_policies END, '{}'::jsonb),
      '{aboutPage}',
      upgraded_about,
      true
    ),
    updated_at = now()
  WHERE id = 1;
END $$;

-- 4. Enforce NOT NULL + JSONB object CHECK constraint (matches payment_settings / courier_settings)
ALTER TABLE public.store_settings
  ALTER COLUMN about_page SET DEFAULT '{}'::jsonb,
  ALTER COLUMN about_page SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'store_settings_about_page_is_object'
      AND conrelid = 'public.store_settings'::regclass
  ) THEN
    ALTER TABLE public.store_settings
      ADD CONSTRAINT store_settings_about_page_is_object
      CHECK (jsonb_typeof(about_page) = 'object');
  END IF;
END $$;

-- 006_admin_profile_and_staff_avatar.sql
-- Adds persistent admin profile and staff avatar columns to store_settings and staff_members

ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS admin_profile JSONB DEFAULT '{"name": "Md Ripon", "email": "admin@uniqdrop.shop", "phone": "01601424748", "designation": "Admin", "avatarUrl": ""}'::jsonb;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS admin_password TEXT;
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS avatar_url TEXT;

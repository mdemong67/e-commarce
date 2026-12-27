-- Migration 007: Add persistent about_page column to store_settings table
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS about_page JSONB DEFAULT '{}'::jsonb;


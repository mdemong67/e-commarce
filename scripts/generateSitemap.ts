import dotenv from 'dotenv';
dotenv.config();
import fs from 'fs';
import path from 'path';
import { generateSitemapXml } from '../src/utils/sitemapGenerator';
import { isSupabaseConfigured, loadSitemapDataFromSupabase } from '../src/lib/supabaseServer';

async function buildSitemapFile() {
  try {
    const publicDir = path.join(process.cwd(), 'public');
    if (!fs.existsSync(publicDir)) {
      fs.mkdirSync(publicDir, { recursive: true });
    }

    let customProducts = undefined;
    let customCategories = undefined;

    if (isSupabaseConfigured()) {
      try {
        const data = await loadSitemapDataFromSupabase();
        if (data?.products && data.products.length > 0) {
          customProducts = data.products as any;
        }
        if (data?.categories && data.categories.length > 0) {
          customCategories = data.categories as any;
        }
      } catch {
        console.warn('Could not load directly from Supabase during sitemap build, using fallback');
      }
    }

    const xml = generateSitemapXml(undefined, customProducts, customCategories);
    const outputPath = path.join(publicDir, 'sitemap.xml');
    fs.writeFileSync(outputPath, xml, 'utf-8');

    console.log(`✅ Successfully generated valid XML sitemap at: ${outputPath}`);
    console.log(`   Canonical Base URL: https://uniqdrop.shop/`);
  } catch (error) {
    console.error('❌ Failed to generate sitemap.xml:', error);
    process.exit(1);
  }
}

buildSitemapFile();

import fs from 'fs';
import path from 'path';
import { initialProducts, initialCategories } from '../data/initialData';
import { Product, Category } from '../types';

const BASE_URL = 'https://uniqdrop.shop';

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getSitemapData(): { products: Product[]; categories: Category[] } {
  let products: Product[] = [...initialProducts];
  let categories: Category[] = [...initialCategories];

  try {
    const dbPath = path.join(process.cwd(), 'uniqdrop_db.json');
    if (fs.existsSync(dbPath)) {
      const fileData = fs.readFileSync(dbPath, 'utf-8');
      const parsed = JSON.parse(fileData);
      if (parsed && Array.isArray(parsed.products) && parsed.products.length > 0) {
        products = parsed.products.filter((p: Product) => !p.isDeleted && (p.productStatus || 'active') === 'active');
      }
      if (parsed && Array.isArray(parsed.categories) && parsed.categories.length > 0) {
        categories = parsed.categories.filter((c: Category) => !c.isDeleted && c.isFeatured !== false);
      }
    }
  } catch (e) {
    console.warn('Could not load uniqdrop_db.json for sitemap, using initialData fallback');
  }

  return { products, categories };
}

export function generateSitemapXml(
  customBaseUrl?: string,
  customProducts?: Product[],
  customCategories?: Category[]
): string {
  const domain = (customBaseUrl || BASE_URL).replace(/\/+$/, '');
  let products: Product[];
  let categories: Category[];

  if (customProducts && Array.isArray(customProducts) && customProducts.length > 0) {
    products = customProducts.filter((p) => !p.isDeleted);
  } else {
    products = getSitemapData().products;
  }

  if (customCategories && Array.isArray(customCategories) && customCategories.length > 0) {
    categories = customCategories.filter((c) => !c.isDeleted && c.isFeatured !== false);
  } else {
    categories = getSitemapData().categories.filter((c) => !c.isDeleted && c.isFeatured !== false);
  }

  const today = new Date().toISOString().split('T')[0];

  const urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [];

  // 1. Core static pages
  urls.push({
    loc: `${domain}/`,
    lastmod: today,
    changefreq: 'daily',
    priority: '1.0',
  });

  urls.push({
    loc: `${domain}/shop`,
    lastmod: today,
    changefreq: 'daily',
    priority: '0.9',
  });

  urls.push({
    loc: `${domain}/top-trending`,
    lastmod: today,
    changefreq: 'daily',
    priority: '0.85',
  });

  urls.push({
    loc: `${domain}/best-sellers`,
    lastmod: today,
    changefreq: 'daily',
    priority: '0.85',
  });

  urls.push({
    loc: `${domain}/flash-sale`,
    lastmod: today,
    changefreq: 'daily',
    priority: '0.85',
  });

  urls.push({
    loc: `${domain}/about`,
    lastmod: today,
    changefreq: 'monthly',
    priority: '0.5',
  });

  urls.push({
    loc: `${domain}/contact`,
    lastmod: today,
    changefreq: 'monthly',
    priority: '0.6',
  });

  urls.push({
    loc: `${domain}/tracking`,
    lastmod: today,
    changefreq: 'monthly',
    priority: '0.4',
  });

  urls.push({
    loc: `${domain}/replacement-policy`,
    lastmod: today,
    changefreq: 'monthly',
    priority: '0.5',
  });

  urls.push({
    loc: `${domain}/shipping-delivery`,
    lastmod: today,
    changefreq: 'monthly',
    priority: '0.5',
  });

  urls.push({
    loc: `${domain}/privacy-policy`,
    lastmod: today,
    changefreq: 'monthly',
    priority: '0.5',
  });

  urls.push({
    loc: `${domain}/terms-conditions`,
    lastmod: today,
    changefreq: 'monthly',
    priority: '0.5',
  });

  urls.push({
    loc: `${domain}/refund-policy`,
    lastmod: today,
    changefreq: 'monthly',
    priority: '0.5',
  });

  // 2. Category Pages (/product-category/:slug and optional subcategories)
  categories.forEach((cat) => {
    const slug = cat.slug || cat.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    urls.push({
      loc: `${domain}/product-category/${encodeURIComponent(slug)}`,
      lastmod: today,
      changefreq: 'daily',
      priority: '0.7',
    });

    if (Array.isArray(cat.subcategories)) {
      cat.subcategories.forEach((sub) => {
        const subSlug = sub.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        urls.push({
          loc: `${domain}/product-category/${encodeURIComponent(slug)}/${encodeURIComponent(subSlug)}`,
          lastmod: today,
          changefreq: 'daily',
          priority: '0.6',
        });
      });
    }
  });

  // 3. Product Canonical Pages (/product/:slug)
  products.forEach((prod) => {
    const slug = prod.slug || prod.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const lastmodDate = prod.createdAt
      ? new Date(prod.createdAt).toISOString().split('T')[0]
      : today;

    urls.push({
      loc: `${domain}/product/${slug}`,
      lastmod: lastmodDate,
      changefreq: 'weekly',
      priority: '0.8',
    });
  });

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

  urls.forEach((url) => {
    xml += `  <url>\n`;
    xml += `    <loc>${escapeXml(url.loc)}</loc>\n`;
    xml += `    <lastmod>${url.lastmod}</lastmod>\n`;
    xml += `    <changefreq>${url.changefreq}</changefreq>\n`;
    xml += `    <priority>${url.priority}</priority>\n`;
    xml += `  </url>\n`;
  });

  xml += `</urlset>\n`;

  return xml;
}

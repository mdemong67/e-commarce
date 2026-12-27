import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useShop } from '../../context/ShopContext';
import { slugify, getCategorySlug } from '../../utils/slugify';
import { isProductOutOfStock } from '../../utils/productStock';
import { evaluateFlashSaleLifecycle } from '../../utils/flashSaleValidation';
import { getVisibleStorefrontCategories } from '../../utils/categoryValidation';
import { ProductCard } from './ProductCard';
import {
  Filter,
  Menu,
  ArrowDownWideNarrow,
  SlidersHorizontal,
  X,
  Search,
  RotateCcw,
  Zap,
  Flame,
  Award,
  ChevronDown,
  PackageX,
  Layers,
  Grid,
  LayoutGrid,
  Cpu,
  Watch,
  Headphones,
  Smartphone,
  Home,
  Utensils,
  Sparkles,
  Gift,
  ShoppingBag,
  Tv,
  Camera,
  Laptop,
  Coffee,
  Lightbulb,
  Lamp,
  Fan,
  Plug,
  Clock,
  Speaker,
  Tablet,
  Gamepad2,
  BatteryCharging,
  Radio,
  Mouse,
  Keyboard,
  Printer,
  HardDrive,
  Wifi,
  Glasses,
  Shirt,
  Crown,
  Gem,
  Scissors,
  Heart,
  Activity,
  Droplet,
  Sun,
  Smile,
  Umbrella,
  Briefcase,
  Footprints,
  Puzzle,
  Dice5,
  Baby,
  Palette,
  Music,
  BookOpen,
  Car,
  Plane,
  Bike,
  Tag,
  Star,
  ShieldCheck,
  Wrench,
  Box,
} from 'lucide-react';

const ICON_MAP: Record<string, any> = {
  smartphone: Smartphone,
  watch: Watch,
  headphones: Headphones,
  speaker: Speaker,
  cpu: Cpu,
  laptop: Laptop,
  tablet: Tablet,
  camera: Camera,
  tv: Tv,
  gamepad2: Gamepad2,
  batterycharging: BatteryCharging,
  radio: Radio,
  mouse: Mouse,
  keyboard: Keyboard,
  printer: Printer,
  harddrive: HardDrive,
  wifi: Wifi,
  glasses: Glasses,
  zap: Zap,
  home: Home,
  utensils: Utensils,
  coffee: Coffee,
  lightbulb: Lightbulb,
  lamp: Lamp,
  fan: Fan,
  flame: Flame,
  plug: Plug,
  clock: Clock,
  sparkles: Sparkles,
  shoppingbag: ShoppingBag,
  shirt: Shirt,
  crown: Crown,
  gem: Gem,
  scissors: Scissors,
  heart: Heart,
  activity: Activity,
  droplet: Droplet,
  sun: Sun,
  smile: Smile,
  umbrella: Umbrella,
  briefcase: Briefcase,
  footprints: Footprints,
  gift: Gift,
  puzzle: Puzzle,
  dice5: Dice5,
  baby: Baby,
  palette: Palette,
  music: Music,
  bookopen: BookOpen,
  car: Car,
  plane: Plane,
  bike: Bike,
  layers: Layers,
  grid: Grid,
  tag: Tag,
  star: Star,
  award: Award,
  shieldcheck: ShieldCheck,
  wrench: Wrench,
  box: Box,
};

const getCategoryIcon = (slugOrName: string, customIconName?: string) => {
  if (customIconName) {
    const directMatch = ICON_MAP[customIconName.toLowerCase().replace(/[^a-z0-9]/g, '')];
    if (directMatch) return directMatch;
  }
  const lower = (slugOrName || '').toLowerCase();
  const directMatch = ICON_MAP[lower.replace(/[^a-z0-9]/g, '')];
  if (directMatch) return directMatch;

  if (lower.includes('smart') || lower.includes('watch') || lower.includes('wearable')) return Watch;
  if (lower.includes('gadget') || lower.includes('cpu')) return Cpu;
  if (lower.includes('electronic') || lower.includes('audio') || lower.includes('speaker') || lower.includes('headphone')) return Headphones;
  if (lower.includes('mobile') || lower.includes('accessories') || lower.includes('charger') || lower.includes('stand') || lower.includes('phone')) return Smartphone;
  if (lower.includes('home') || lower.includes('lifestyle') || lower.includes('living') || lower.includes('decor')) return Home;
  if (lower.includes('kitchen') || lower.includes('blender') || lower.includes('chopper') || lower.includes('utensil') || lower.includes('food')) return Utensils;
  if (lower.includes('beauty') || lower.includes('personal') || lower.includes('skin') || lower.includes('care')) return Sparkles;
  if (lower.includes('gift') || lower.includes('toy') || lower.includes('kid')) return Gift;
  if (lower.includes('fashion') || lower.includes('bag') || lower.includes('wallet') || lower.includes('cloth') || lower.includes('eyewear')) return ShoppingBag;
  return Layers;
};

const getCategorySoftStyle = (slugOrName: string, index = 0) => {
  const lower = (slugOrName || '').toLowerCase();

  if (lower === 'all' || !lower) {
    return {
      iconBg: 'bg-blue-50 text-blue-600 border border-blue-100',
      activeBg: 'bg-blue-50/90 text-blue-700 font-bold',
      activeBorder: 'border-blue-500',
      hoverBg: 'hover:bg-blue-50/50',
      hoverText: 'hover:text-blue-700',
      badgeBg: 'bg-blue-100/70 text-blue-700',
    };
  }
  if (lower.includes('smart') || lower.includes('gadget') || lower.includes('cpu')) {
    return {
      iconBg: 'bg-indigo-50 text-indigo-600 border border-indigo-100/80',
      activeBg: 'bg-indigo-50/90 text-indigo-700 font-bold',
      activeBorder: 'border-indigo-500',
      hoverBg: 'hover:bg-indigo-50/50',
      hoverText: 'hover:text-indigo-700',
      badgeBg: 'bg-indigo-100/70 text-indigo-700',
    };
  }
  if (lower.includes('mobile') || lower.includes('accessor') || lower.includes('phone') || lower.includes('charger')) {
    return {
      iconBg: 'bg-sky-50 text-sky-600 border border-sky-100/80',
      activeBg: 'bg-sky-50/90 text-sky-700 font-bold',
      activeBorder: 'border-sky-500',
      hoverBg: 'hover:bg-sky-50/50',
      hoverText: 'hover:text-sky-700',
      badgeBg: 'bg-sky-100/70 text-sky-700',
    };
  }
  if (lower.includes('fashion') || lower.includes('bag') || lower.includes('wallet') || lower.includes('cloth') || lower.includes('eyewear')) {
    return {
      iconBg: 'bg-rose-50 text-rose-600 border border-rose-100/80',
      activeBg: 'bg-rose-50/90 text-rose-700 font-bold',
      activeBorder: 'border-rose-500',
      hoverBg: 'hover:bg-rose-50/50',
      hoverText: 'hover:text-rose-700',
      badgeBg: 'bg-rose-100/70 text-rose-700',
    };
  }
  if (lower.includes('electronic') || lower.includes('audio') || lower.includes('speaker') || lower.includes('headphone')) {
    return {
      iconBg: 'bg-violet-50 text-violet-600 border border-violet-100/80',
      activeBg: 'bg-violet-50/90 text-violet-700 font-bold',
      activeBorder: 'border-violet-500',
      hoverBg: 'hover:bg-violet-50/50',
      hoverText: 'hover:text-violet-700',
      badgeBg: 'bg-violet-100/70 text-violet-700',
    };
  }
  if (lower.includes('home') || lower.includes('decor') || lower.includes('living')) {
    return {
      iconBg: 'bg-amber-50 text-amber-600 border border-amber-100/80',
      activeBg: 'bg-amber-50/90 text-amber-700 font-bold',
      activeBorder: 'border-amber-500',
      hoverBg: 'hover:bg-amber-50/50',
      hoverText: 'hover:text-amber-700',
      badgeBg: 'bg-amber-100/70 text-amber-700',
    };
  }
  if (lower.includes('gift')) {
    return {
      iconBg: 'bg-pink-50 text-pink-600 border border-pink-100/80',
      activeBg: 'bg-pink-50/90 text-pink-700 font-bold',
      activeBorder: 'border-pink-500',
      hoverBg: 'hover:bg-pink-50/50',
      hoverText: 'hover:text-pink-700',
      badgeBg: 'bg-pink-100/70 text-pink-700',
    };
  }
  if (lower.includes('toy') || lower.includes('kid')) {
    return {
      iconBg: 'bg-emerald-50 text-emerald-600 border border-emerald-100/80',
      activeBg: 'bg-emerald-50/90 text-emerald-700 font-bold',
      activeBorder: 'border-emerald-500',
      hoverBg: 'hover:bg-emerald-50/50',
      hoverText: 'hover:text-emerald-700',
      badgeBg: 'bg-emerald-100/70 text-emerald-700',
    };
  }
  if (lower.includes('lifestyle')) {
    return {
      iconBg: 'bg-teal-50 text-teal-600 border border-teal-100/80',
      activeBg: 'bg-teal-50/90 text-teal-700 font-bold',
      activeBorder: 'border-teal-500',
      hoverBg: 'hover:bg-teal-50/50',
      hoverText: 'hover:text-teal-700',
      badgeBg: 'bg-teal-100/70 text-teal-700',
    };
  }

  const PALETTES = [
    { iconBg: 'bg-blue-50 text-blue-600 border border-blue-100', activeBg: 'bg-blue-50/90 text-blue-700 font-bold', activeBorder: 'border-blue-500', hoverBg: 'hover:bg-blue-50/50', hoverText: 'hover:text-blue-700', badgeBg: 'bg-blue-100/70 text-blue-700' },
    { iconBg: 'bg-indigo-50 text-indigo-600 border border-indigo-100', activeBg: 'bg-indigo-50/90 text-indigo-700 font-bold', activeBorder: 'border-indigo-500', hoverBg: 'hover:bg-indigo-50/50', hoverText: 'hover:text-indigo-700', badgeBg: 'bg-indigo-100/70 text-indigo-700' },
    { iconBg: 'bg-rose-50 text-rose-600 border border-rose-100', activeBg: 'bg-rose-50/90 text-rose-700 font-bold', activeBorder: 'border-rose-500', hoverBg: 'hover:bg-rose-50/50', hoverText: 'hover:text-rose-700', badgeBg: 'bg-rose-100/70 text-rose-700' },
    { iconBg: 'bg-amber-50 text-amber-600 border border-amber-100', activeBg: 'bg-amber-50/90 text-amber-700 font-bold', activeBorder: 'border-amber-500', hoverBg: 'hover:bg-amber-50/50', hoverText: 'hover:text-amber-700', badgeBg: 'bg-amber-100/70 text-amber-700' },
    { iconBg: 'bg-emerald-50 text-emerald-600 border border-emerald-100', activeBg: 'bg-emerald-50/90 text-emerald-700 font-bold', activeBorder: 'border-emerald-500', hoverBg: 'hover:bg-emerald-50/50', hoverText: 'hover:text-emerald-700', badgeBg: 'bg-emerald-100/70 text-emerald-700' },
  ];
  return PALETTES[index % PALETTES.length];
};

export const ShopPage: React.FC = () => {
  const { products, categories, filterState, setFilterState, resetFilters, settings, setActiveTab, navigateToCategory, navigateToCollection, loading } = useShop();
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const maxCatalogPrice = React.useMemo(() => {
    const highest = (products || []).reduce((max, p) => Math.max(max, Number(p?.salePrice) || 0), 0);
    return Math.max(10000, Math.ceil(highest / 500) * 500);
  }, [products]);
  const [priceSliderVal, setPriceSliderVal] = useState<number>(
    filterState.priceRange[1] > 0 && filterState.priceRange[1] < maxCatalogPrice
      ? filterState.priceRange[1]
      : maxCatalogPrice
  );
  React.useEffect(() => {
    const nextMax = filterState.priceRange[1];
    if (!nextMax || nextMax >= maxCatalogPrice) {
      setPriceSliderVal(maxCatalogPrice);
    } else {
      setPriceSliderVal(nextMax);
    }
  }, [filterState.priceRange, maxCatalogPrice]);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});

  const sortedCategories = React.useMemo(
    () => getVisibleStorefrontCategories(categories),
    [categories]
  );

  React.useEffect(() => {
    const store = settings?.storeName || 'UniqDrop';
    let title = '';
    let description = '';

    if (filterState.searchQuery.trim()) {
      title = `Search: "${filterState.searchQuery}" - ${store} Bangladesh`;
      description = `Search results for "${filterState.searchQuery}" at ${store} Bangladesh. Discover trending gadgets & unique products.`;
    } else if (filterState.onlyFlashSale) {
      title = `⚡ Flash Sale - ${store} Bangladesh`;
      description = `Exclusive limited-time Flash Sale discounts at ${store} Bangladesh. Shop before time runs out!`;
      const canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) canonicalEl.setAttribute('href', 'https://uniqdrop.shop/flash-sale');
      const ogUrl = document.querySelector('meta[property="og:url"]');
      if (ogUrl) ogUrl.setAttribute('content', 'https://uniqdrop.shop/flash-sale');
    } else if (filterState.onlyTrending) {
      title = `🔥 Top Trending Products - ${store} Bangladesh`;
      description = `Explore the most viral and top trending gadgets right now in Bangladesh on ${store}.`;
      const canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) canonicalEl.setAttribute('href', 'https://uniqdrop.shop/top-trending');
      const ogUrl = document.querySelector('meta[property="og:url"]');
      if (ogUrl) ogUrl.setAttribute('content', 'https://uniqdrop.shop/top-trending');
    } else if (filterState.onlyBestSeller) {
      title = `🏆 Best Sellers - ${store} Bangladesh`;
      description = `Discover our top best-selling gadgets and customer favorite products at ${store} Bangladesh.`;
      const canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) canonicalEl.setAttribute('href', 'https://uniqdrop.shop/best-sellers');
      const ogUrl = document.querySelector('meta[property="og:url"]');
      if (ogUrl) ogUrl.setAttribute('content', 'https://uniqdrop.shop/best-sellers');
    } else if (filterState.category && filterState.category !== 'All') {
      const selectedCat = sortedCategories.find(
        (c) =>
          c.slug.toLowerCase() === filterState.category.toLowerCase() ||
          c.name.toLowerCase() === filterState.category.toLowerCase()
      );
      const catName = selectedCat?.name || filterState.category;
      const catSlug = getCategorySlug(filterState.category, sortedCategories);
      if (filterState.subcategory) {
        title = `${filterState.subcategory} - ${catName} - ${store} Bangladesh`;
        description = `Shop ${filterState.subcategory} under ${catName} online in Bangladesh with Cash on Delivery at ${store}.`;
      } else {
        title = `${catName} - ${store} Bangladesh`;
        description = `Shop the best ${catName} products online in Bangladesh with Cash on Delivery at ${store}.`;
      }
      const canonicalPath = filterState.subcategory
        ? `/product-category/${catSlug}/${slugify(filterState.subcategory)}`
        : `/product-category/${catSlug}`;
      const canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) canonicalEl.setAttribute('href', `https://uniqdrop.shop${canonicalPath}`);
      const ogUrl = document.querySelector('meta[property="og:url"]');
      if (ogUrl) ogUrl.setAttribute('content', `https://uniqdrop.shop${canonicalPath}`);
    } else {
      title = `All Products - ${store} Bangladesh`;
      description = `Browse the entire collection of innovative gadgets, tech accessories, and lifestyle essentials at ${store} Bangladesh.`;
      const canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) canonicalEl.setAttribute('href', 'https://uniqdrop.shop/shop');
      const ogUrl = document.querySelector('meta[property="og:url"]');
      if (ogUrl) ogUrl.setAttribute('content', 'https://uniqdrop.shop/shop');
    }

    document.title = title;

    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', title);

    const metaTitle = document.querySelector('meta[name="title"]');
    if (metaTitle) metaTitle.setAttribute('content', title);

    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', description);

    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', description);
  }, [
    filterState.searchQuery,
    filterState.category,
    filterState.subcategory,
    filterState.onlyFlashSale,
    filterState.onlyTrending,
    filterState.onlyBestSeller,
    categories,
    settings?.storeName,
  ]);

  // Apply filtering & sorting logic
  let filteredProducts = Array.isArray(products) ? products.filter((p) => p && !p.isDeleted && (p.productStatus || 'active') === 'active') : [];

  // Search filter
  if (filterState.searchQuery.trim()) {
    const q = filterState.searchQuery.toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);
    filteredProducts = filteredProducts.filter((p) => {
      if (!p) return false;
      const pName = (p.name || '').toLowerCase();
      const pCat = (p.category || '').toLowerCase();
      const pBrand = (p.brand || '').toLowerCase();
      const pTags = Array.isArray(p.tags) ? p.tags.map((t) => String(t || '').toLowerCase()) : [];
      const pShortDesc = (p.shortDescription || '').toLowerCase();
      const pFullDesc = (p.fullDescription || '').toLowerCase();

      const pWords = pName.split(/[\s\-_,./\(\)]+/).filter(Boolean);
      const pCatWords = pCat.split(/[\s\-_,./\(\)]+/).filter(Boolean);

      return terms.every((term) => {
        // Tag match (exact, prefix, word prefix, phrase)
        const tagMatch = pTags.some((t) => {
          if (t === term || t.startsWith(term)) return true;
          const tWords = t.split(/[\s\-_,./\(\)]+/).filter(Boolean);
          return tWords.some((tw) => tw.startsWith(term)) || (term.length >= 4 && t.includes(term));
        });

        // Name match (starts with, word starts with, phrase if length >= 3)
        const nameMatch =
          pName === term ||
          pName.startsWith(term) ||
          pWords.some((w) => w === term || w.startsWith(term)) ||
          (term.length >= 3 && pName.includes(term));

        // Category & Brand & SKU
        const catMatch = pCat === term || pCatWords.some((cw) => cw.startsWith(term));
        const brandMatch = pBrand.startsWith(term);
        const skuMatch = (p.sku || '').toLowerCase().startsWith(term);

        // Descriptions only for long specific keywords (>= 4 chars) to avoid false positives
        const descMatch = term.length >= 4 && (pShortDesc.includes(term) || pFullDesc.includes(term));

        return tagMatch || nameMatch || catMatch || brandMatch || skuMatch || descMatch;
      });
    });
  }

  // Category filter
  if (filterState.category && filterState.category !== 'All' && filterState.category !== 'all') {
    const filterCatLower = filterState.category.toLowerCase().trim();
    const selectedCat = sortedCategories.find(
      (c) =>
        c.slug.toLowerCase().trim() === filterCatLower ||
        c.name.toLowerCase().trim() === filterCatLower ||
        c.id.toLowerCase().trim() === filterCatLower
    );

    filteredProducts = filteredProducts.filter((p) => {
      const pCat = (p.category || '').toLowerCase().trim();
      if (pCat === filterCatLower) return true;
      if (selectedCat) {
        return (
          pCat === selectedCat.name.toLowerCase().trim() ||
          pCat === selectedCat.slug.toLowerCase().trim()
        );
      }
      return false;
    });
  }

  // Subcategory filter
  if (filterState.subcategory && filterState.subcategory.trim()) {
    const subLower = filterState.subcategory.toLowerCase().trim();
    filteredProducts = filteredProducts.filter((p) => {
      const pSub = (p.subcategory || '').toLowerCase().trim();
      if (pSub === subLower) return true;
      const pTags = Array.isArray(p.tags) ? p.tags.map((t) => String(t || '').toLowerCase().trim()) : [];
      if (pTags.includes(subLower)) return true;
      const pName = (p.name || '').toLowerCase();
      return pName.includes(subLower);
    });
  }

  // Active Category Name formatted
  const activeCategoryName = React.useMemo(() => {
    if (!filterState.category || filterState.category === 'All' || filterState.category === 'all') return 'All';
    const match = sortedCategories.find(
      (c) =>
        c.slug.toLowerCase().trim() === filterState.category.toLowerCase().trim() ||
        c.name.toLowerCase().trim() === filterState.category.toLowerCase().trim()
    );
    return match ? match.name : filterState.category;
  }, [filterState.category, sortedCategories]);

  // Page Heading title
  const pageHeading = React.useMemo(() => {
    if (filterState.searchQuery.trim()) {
      return `Search: "${filterState.searchQuery}"`;
    }
    if (filterState.onlyTrending) {
      return 'Top Trending Products';
    }
    if (filterState.onlyBestSeller) {
      return 'Best Sellers';
    }
    if (filterState.onlyFlashSale) {
      return 'Flash Sale';
    }
    if (activeCategoryName !== 'All') {
      return filterState.subcategory ? `${filterState.subcategory} (${activeCategoryName})` : activeCategoryName;
    }
    return 'All Products';
  }, [filterState.searchQuery, filterState.onlyTrending, filterState.onlyBestSeller, filterState.onlyFlashSale, activeCategoryName, filterState.subcategory]);

  // Special badges (Flash Sale gated by active campaign lifecycle)
  if (filterState.onlyFlashSale) {
    const isFlashCampaignVisible = evaluateFlashSaleLifecycle(settings).shouldDisplayOnStorefront;
    filteredProducts = isFlashCampaignVisible ? filteredProducts.filter((p) => p.isFlashSale) : [];
  }
  if (filterState.onlyTrending) {
    filteredProducts = filteredProducts.filter((p) => p.isTrending);
  }
  if (filterState.onlyBestSeller) {
    filteredProducts = filteredProducts.filter((p) => p.isBestSeller);
  }
  if (filterState.onlyInStock) {
    filteredProducts = filteredProducts.filter((p) => !isProductOutOfStock(p));
  }

  // Price Range (AUD-27: only filter when user has set a cap below maxCatalogPrice)
  if (filterState.priceRange[1] > 0 && filterState.priceRange[1] < maxCatalogPrice) {
    filteredProducts = filteredProducts.filter(
      (p) => p.salePrice <= filterState.priceRange[1]
    );
  }

  // Sorting
  if (filterState.sortBy === 'price-low') {
    filteredProducts.sort((a, b) => a.salePrice - b.salePrice);
  } else if (filterState.sortBy === 'price-high') {
    filteredProducts.sort((a, b) => b.salePrice - a.salePrice);
  } else if (filterState.sortBy === 'rating') {
    filteredProducts.sort((a, b) => b.rating - a.rating);
  } else if (filterState.sortBy === 'newest') {
    filteredProducts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }


  return (
    <div className="max-w-[1320px] mx-auto py-6 sm:py-8 px-3 sm:px-4">
      {/* Breadcrumbs matching Reference Image */}
      <nav className="flex items-center gap-2 text-[14px] text-slate-500 mb-5 sm:mb-6 font-medium">
        <button
          onClick={() => {
            setActiveTab('home');
          }}
          className="hover:text-blue-600 transition-colors cursor-pointer"
        >
          Home
        </button>
        <span className="text-slate-400">/</span>
        {filterState.onlyTrending ? (
          <span className="font-bold text-slate-900">Top Trending</span>
        ) : filterState.onlyBestSeller ? (
          <span className="font-bold text-slate-900">Best Sellers</span>
        ) : filterState.onlyFlashSale ? (
          <span className="font-bold text-slate-900">Flash Sale</span>
        ) : activeCategoryName !== 'All' ? (
          <>
            <button
              onClick={() => {
                if (filterState.subcategory) {
                  navigateToCategory(filterState.category);
                }
              }}
              className={filterState.subcategory ? "hover:text-blue-600 transition-colors cursor-pointer" : "font-bold text-slate-900"}
            >
              {activeCategoryName}
            </button>
            {filterState.subcategory && (
              <>
                <span className="text-slate-400">/</span>
                <span className="font-bold text-slate-900">
                  {filterState.subcategory}
                </span>
              </>
            )}
          </>
        ) : (
          <span className="font-bold text-slate-900">All Products</span>
        )}
      </nav>

      <div className="flex flex-col lg:flex-row gap-4 lg:gap-5 xl:gap-6 items-start">
        {/* Sidebar Filters (Desktop) matching Reference Image */}
        <aside className="hidden lg:block w-72 lg:w-[290px] xl:w-[320px] shrink-0 space-y-4 lg:sticky lg:top-24">
          {/* Card 1: Filter By Price */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-blue-200/80 shadow-xs space-y-3.5">
            <h3 className="font-bold text-slate-900 text-[15px]">
              Filter By Price
            </h3>
            <div className="space-y-3">
              <input
                type="range"
                min={0}
                max={maxCatalogPrice}
                step={200}
                value={Math.min(priceSliderVal, maxCatalogPrice)}
                onChange={(e) => setPriceSliderVal(Number(e.target.value))}
                className="w-full accent-blue-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer"
              />
              <div className="flex items-center justify-between text-xs sm:text-[13px] font-semibold text-slate-700">
                <span>
                  Price: <span className="font-bold text-slate-900">৳0 — ৳{priceSliderVal.toLocaleString()}</span>
                </span>
                <button
                  onClick={() => setFilterState((prev) => ({ ...prev, priceRange: [0, priceSliderVal] }))}
                  className="px-4 py-1.5 bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-800 border border-slate-200/90 rounded-full font-bold text-xs transition-colors cursor-pointer shadow-2xs"
                >
                  Filter
                </button>
              </div>
            </div>
          </div>

          {/* Card 2: Product Categories */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-blue-200/80 shadow-xs space-y-3">
            <div className="pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-[15px]">
                Product Categories
              </h3>
            </div>

            <div className="space-y-1">
              {/* All Products Item */}
              <button
                onClick={() => {
                  navigateToCategory('All');
                }}
                className={`w-full text-left py-2.5 px-3 rounded-xl transition-colors flex items-center justify-between cursor-pointer ${
                  (filterState.category === 'All' || !filterState.category) && !filterState.onlyFlashSale && !filterState.onlyTrending && !filterState.onlyBestSeller
                    ? 'font-bold text-blue-600 bg-blue-50/80 text-[14px]'
                    : 'text-slate-700 hover:text-blue-600 hover:bg-slate-50 font-semibold text-[14px]'
                }`}
              >
                <span>All Products</span>
                <span className="text-xs text-slate-400 font-bold">{products.filter((p) => !p.isDeleted && (p.productStatus || 'active') === 'active').length}</span>
              </button>

              {/* Category Items */}
              {sortedCategories.map((cat) => {
                const isCatActive =
                  filterState.category.toLowerCase() === cat.slug.toLowerCase() ||
                  filterState.category.toLowerCase() === cat.name.toLowerCase();
                const hasSub = Array.isArray(cat.subcategories) && cat.subcategories.length > 0;
                const isExpanded = expandedCats[cat.id] ?? isCatActive;

                return (
                  <div key={cat.id} className="space-y-1">
                    <div
                      className={`w-full flex items-center justify-between py-2.5 px-3 rounded-xl transition-colors cursor-pointer ${
                        isCatActive && !filterState.subcategory
                          ? 'font-bold text-blue-600 bg-blue-50/80'
                          : 'text-slate-700 hover:text-blue-600 hover:bg-slate-50 font-semibold'
                      }`}
                    >
                      <button
                        onClick={() => {
                          navigateToCategory(cat.slug);
                        }}
                        className="flex-1 text-left truncate text-[14px]"
                      >
                        {cat.name}
                      </button>
                      {hasSub && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedCats((prev) => ({ ...prev, [cat.id]: !isExpanded }));
                          }}
                          className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </button>
                      )}
                    </div>

                    {/* Subcategories (only shown if added by admin and expanded) */}
                    {hasSub && isExpanded && (
                      <div className="pl-3.5 py-1 space-y-1 border-l-2 border-slate-200/70 ml-4">
                        {cat.subcategories?.map((sub, i) => {
                          const isSubActive =
                            isCatActive &&
                            filterState.subcategory?.toLowerCase() === sub.toLowerCase();
                          return (
                            <button
                              key={i}
                              onClick={() => {
                                navigateToCategory(cat.slug, sub);
                              }}
                              className={`block w-full text-left text-xs sm:text-[13px] py-1 truncate cursor-pointer font-medium transition-colors ${
                                isSubActive
                                  ? 'text-blue-600 font-bold'
                                  : 'text-slate-600 hover:text-blue-600'
                              }`}
                            >
                              {sub}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Card 3: Quick Highlights & Reset */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-blue-200/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-[15px]">
                Special Deals
              </h3>
              <button
                onClick={resetFilters}
                className="text-xs text-blue-600 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-3 py-1.5 px-1 cursor-pointer text-slate-700 hover:text-slate-900 select-none transition-colors">
                <input
                  type="checkbox"
                  checked={filterState.onlyFlashSale}
                  onChange={(e) => {
                    if (e.target.checked) {
                      navigateToCollection('flash-sale');
                    } else {
                      navigateToCategory('All');
                    }
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                />
                <span className="flex items-center gap-2 font-bold text-amber-600 text-[14px]">
                  <Zap className="w-4 h-4 fill-amber-500 text-amber-500 shrink-0" /> Flash Sale Deals
                </span>
              </label>

              <label className="flex items-center gap-3 py-1.5 px-1 cursor-pointer text-slate-700 hover:text-slate-900 select-none transition-colors">
                <input
                  type="checkbox"
                  checked={filterState.onlyTrending}
                  onChange={(e) => {
                    if (e.target.checked) {
                      navigateToCollection('top-trending');
                    } else {
                      navigateToCategory('All');
                    }
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                />
                <span className="flex items-center gap-2 font-bold text-rose-700 text-[14px]">
                  <Flame className="w-4 h-4 fill-rose-500 text-rose-500 shrink-0" /> Trending Items
                </span>
              </label>

              <label className="flex items-center gap-3 py-1.5 px-1 cursor-pointer text-slate-700 hover:text-slate-900 select-none transition-colors">
                <input
                  type="checkbox"
                  checked={filterState.onlyBestSeller}
                  onChange={(e) => {
                    if (e.target.checked) {
                      navigateToCollection('best-sellers');
                    } else {
                      navigateToCategory('All');
                    }
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                />
                <span className="flex items-center gap-2 font-bold text-emerald-700 text-[14px]">
                  <Award className="w-4 h-4 text-emerald-600 shrink-0" /> Best Sellers
                </span>
              </label>
            </div>
          </div>
        </aside>

        {/* Main Products Content */}
        <div className="flex-1 w-full space-y-4">
          {/* Top Control Bar */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-blue-200/80 shadow-xs">
            {/* Desktop View (lg and up) */}
            <div className="hidden lg:flex items-center justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-slate-900 tracking-tight leading-none">
                  {pageHeading}
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Showing <span className="font-bold text-slate-900">{filteredProducts.length}</span> results
                </p>
              </div>

              {/* Sorting Dropdown (Desktop) */}
              <div className="relative flex items-center group">
                <select
                  value={filterState.sortBy}
                  onChange={(e) =>
                    setFilterState((prev) => ({
                      ...prev,
                      sortBy: e.target.value as any,
                    }))
                  }
                  className="appearance-none bg-white border border-slate-300 hover:border-slate-400 focus:border-blue-500 rounded-2xl pl-4 pr-11 h-11 text-slate-800 font-bold text-[13.5px] sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 cursor-pointer transition-all"
                >
                  <option value="default">Default sorting</option>
                  <option value="price-low">Sort by price: low to high</option>
                  <option value="price-high">Sort by price: high to low</option>
                  <option value="newest">Sort by latest</option>
                  <option value="rating">Sort by popularity</option>
                </select>
                <ChevronDown className="w-4.5 h-4.5 text-slate-500 group-hover:text-slate-800 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 transition-colors stroke-[2.2]" />
              </div>
            </div>

            {/* Mobile View (< lg screen) matching User Reference */}
            <div className="lg:hidden space-y-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                {pageHeading}
              </h1>

              <div className="flex items-center justify-between pt-1">
                {/* Left: Show Filter with Hamburger Icon */}
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(true)}
                  className="flex items-center gap-2 text-slate-800 hover:text-blue-600 font-semibold text-[14px] cursor-pointer py-1 select-none transition-colors"
                >
                  <Menu className="w-4.5 h-4.5 text-slate-800 shrink-0" strokeWidth={2.2} />
                  <span>Show Filter</span>
                </button>

                {/* Right: Sorting Icon with overlay native select */}
                <div className="relative flex items-center justify-center p-1.5 text-slate-800 hover:text-blue-600 transition-colors cursor-pointer" title="Sort products">
                  <ArrowDownWideNarrow className="w-5 h-5 shrink-0" strokeWidth={2.2} />
                  <select
                    value={filterState.sortBy}
                    onChange={(e) =>
                      setFilterState((prev) => ({
                        ...prev,
                        sortBy: e.target.value as any,
                      }))
                    }
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10"
                    title="Sort products"
                  >
                    <option value="default">Default sorting</option>
                    <option value="price-low">Sort by price: low to high</option>
                    <option value="price-high">Sort by price: high to low</option>
                    <option value="newest">Sort by latest</option>
                    <option value="rating">Sort by popularity</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Products Grid */}
          {loading && filteredProducts.length === 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3 lg:gap-3.5">
              {[...Array(8)].map((_, i) => (
                <div
                  key={`shop-skel-${i}`}
                  className="bg-white rounded-2xl border border-slate-100 p-2.5 sm:p-3 shadow-xs space-y-2.5 animate-pulse"
                >
                  <div className="w-full aspect-square bg-slate-100 rounded-xl" />
                  <div className="h-2.5 bg-slate-100 rounded-md w-1/3" />
                  <div className="h-3.5 bg-slate-100 rounded-md w-4/5" />
                  <div className="flex items-center justify-between pt-1">
                    <div className="h-4 bg-slate-100 rounded-md w-1/2" />
                    <div className="h-7 w-7 bg-slate-100 rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3 lg:gap-3.5">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-blue-200/80 p-12 text-center space-y-4 my-8">
              <PackageX className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-lg font-bold text-slate-900">No Products Found In This Category</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                We couldn't find any products in this category matching your filters. Try selecting another category or resetting filters.
              </p>
              <button
                onClick={resetFilters}
                className="bg-blue-600 hover:bg-blue-700 text-white font-extrabold px-6 py-2.5 rounded-xl text-xs shadow-md cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Slide-Over Drawer (Opens smoothly from Left to Right with AnimatePresence) */}
      <AnimatePresence>
        {mobileFilterOpen && (
          <div className="fixed inset-0 z-50 lg:hidden overflow-hidden flex justify-start">
            {/* Backdrop with smooth fade */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeInOut' }}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-pointer"
              onClick={() => setMobileFilterOpen(false)}
            />

            {/* Left-side Drawer Panel with smooth slide-in from left to right */}
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'tween', ease: [0.16, 1, 0.3, 1], duration: 0.32 }}
              className="relative w-full max-w-[320px] sm:max-w-sm bg-slate-50 h-full shadow-2xl flex flex-col z-10"
            >
            {/* Header */}
            <div className="p-4 bg-white border-b border-blue-200/80 flex items-center justify-between shrink-0 shadow-2xs">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4.5 h-4.5 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-base">
                  Filter Catalog
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                aria-label="Close filters"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Content with identical Modern Sidebar Cards */}
            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              {/* Card 1: Filter By Price */}
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-blue-200/80 shadow-xs space-y-3">
                <h3 className="font-bold text-slate-900 text-[15px]">
                  Filter By Price
                </h3>
                <div className="space-y-3">
                  <input
                    type="range"
                    min={0}
                    max={maxCatalogPrice}
                    step={200}
                    value={Math.min(priceSliderVal, maxCatalogPrice)}
                    onChange={(e) => setPriceSliderVal(Number(e.target.value))}
                    className="w-full accent-blue-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-xs sm:text-[13px] font-semibold text-slate-700">
                    <span>
                      Price: <span className="font-bold text-slate-900">৳0 — ৳{priceSliderVal.toLocaleString()}</span>
                    </span>
                    <button
                      onClick={() => {
                        setFilterState((prev) => ({ ...prev, priceRange: [0, priceSliderVal] }));
                        setMobileFilterOpen(false);
                      }}
                      className="px-4 py-1.5 bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-800 border border-slate-200/90 rounded-full font-bold text-xs transition-colors cursor-pointer shadow-2xs"
                    >
                      Filter
                    </button>
                  </div>
                </div>
              </div>

              {/* Card 2: Product Categories (Matching Desktop Modern Sidebar) */}
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-blue-200/80 shadow-xs space-y-3">
                <div className="pb-2 border-b border-slate-100">
                  <h3 className="font-bold text-slate-900 text-[15px]">
                    Product Categories
                  </h3>
                </div>

                <div className="space-y-1">
                  {/* All Products Item */}
                  <button
                    onClick={() => {
                      navigateToCategory('All');
                      setMobileFilterOpen(false);
                    }}
                    className={`w-full text-left py-2.5 px-3 rounded-xl transition-colors flex items-center justify-between cursor-pointer ${
                      (filterState.category === 'All' || !filterState.category) &&
                      !filterState.onlyFlashSale &&
                      !filterState.onlyTrending &&
                      !filterState.onlyBestSeller
                        ? 'font-bold text-blue-600 bg-blue-50/80 text-[14px]'
                        : 'text-slate-700 hover:text-blue-600 hover:bg-slate-50 font-semibold text-[14px]'
                    }`}
                  >
                    <span>All Products</span>
                    <span className="text-xs text-slate-400 font-bold">{products.filter((p) => !p.isDeleted && (p.productStatus || 'active') === 'active').length}</span>
                  </button>

                  {/* Category Items */}
                  {sortedCategories.map((cat) => {
                    const isCatActive =
                      filterState.category.toLowerCase() === cat.slug.toLowerCase() ||
                      filterState.category.toLowerCase() === cat.name.toLowerCase();
                    const hasSub = Array.isArray(cat.subcategories) && cat.subcategories.length > 0;
                    const isExpanded = expandedCats[cat.id] ?? isCatActive;

                    return (
                      <div key={cat.id} className="space-y-1">
                        <div
                          className={`w-full flex items-center justify-between py-2.5 px-3 rounded-xl transition-colors cursor-pointer ${
                            isCatActive && !filterState.subcategory
                              ? 'font-bold text-blue-600 bg-blue-50/80'
                              : 'text-slate-700 hover:text-blue-600 hover:bg-slate-50 font-semibold'
                          }`}
                        >
                          <button
                            onClick={() => {
                              navigateToCategory(cat.slug);
                              setMobileFilterOpen(false);
                            }}
                            className="flex-1 text-left truncate text-[14px]"
                          >
                            {cat.name}
                          </button>
                          {hasSub && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedCats((prev) => ({ ...prev, [cat.id]: !isExpanded }));
                              }}
                              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <ChevronDown
                                className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                              />
                            </button>
                          )}
                        </div>

                        {/* Subcategories */}
                        {hasSub && isExpanded && (
                          <div className="pl-3.5 py-1 space-y-1 border-l-2 border-slate-200/70 ml-4">
                            {cat.subcategories?.map((sub, i) => {
                              const isSubActive =
                                isCatActive &&
                                filterState.subcategory?.toLowerCase() === sub.toLowerCase();
                              return (
                                <button
                                  key={i}
                                  onClick={() => {
                                    navigateToCategory(cat.slug, sub);
                                    setMobileFilterOpen(false);
                                  }}
                                  className={`block w-full text-left text-xs sm:text-[13px] py-1.5 truncate cursor-pointer font-medium transition-colors ${
                                    isSubActive
                                      ? 'text-blue-600 font-bold'
                                      : 'text-slate-600 hover:text-blue-600'
                                  }`}
                                >
                                  {sub}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Card 3: Special Deals (Matching Desktop Modern Sidebar) */}
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-blue-200/80 shadow-xs space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <h3 className="font-bold text-slate-900 text-[15px]">
                    Special Deals
                  </h3>
                  <button
                    onClick={() => {
                      resetFilters();
                      setMobileFilterOpen(false);
                    }}
                    className="text-xs text-blue-600 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-3 py-1.5 px-1 cursor-pointer text-slate-700 hover:text-slate-900 select-none transition-colors">
                    <input
                      type="checkbox"
                      checked={filterState.onlyFlashSale}
                      onChange={(e) => {
                        if (e.target.checked) {
                          navigateToCollection('flash-sale');
                        } else {
                          navigateToCategory('All');
                        }
                        setMobileFilterOpen(false);
                      }}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                    />
                    <span className="flex items-center gap-2 font-bold text-amber-600 text-[14px]">
                      <Zap className="w-4 h-4 fill-amber-500 text-amber-500 shrink-0" /> Flash Sale Deals
                    </span>
                  </label>

                  <label className="flex items-center gap-3 py-1.5 px-1 cursor-pointer text-slate-700 hover:text-slate-900 select-none transition-colors">
                    <input
                      type="checkbox"
                      checked={filterState.onlyTrending}
                      onChange={(e) => {
                        if (e.target.checked) {
                          navigateToCollection('top-trending');
                        } else {
                          navigateToCategory('All');
                        }
                        setMobileFilterOpen(false);
                      }}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                    />
                    <span className="flex items-center gap-2 font-bold text-rose-700 text-[14px]">
                      <Flame className="w-4 h-4 fill-rose-500 text-rose-500 shrink-0" /> Trending Items
                    </span>
                  </label>

                  <label className="flex items-center gap-3 py-1.5 px-1 cursor-pointer text-slate-700 hover:text-slate-900 select-none transition-colors">
                    <input
                      type="checkbox"
                      checked={filterState.onlyBestSeller}
                      onChange={(e) => {
                        if (e.target.checked) {
                          navigateToCollection('best-sellers');
                        } else {
                          navigateToCategory('All');
                        }
                        setMobileFilterOpen(false);
                      }}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                    />
                    <span className="flex items-center gap-2 font-bold text-emerald-700 text-[14px]">
                      <Award className="w-4 h-4 text-emerald-600 shrink-0" /> Best Sellers
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-4 bg-white border-t border-slate-200/80 flex items-center gap-2.5 shrink-0 shadow-2xs">
              <button
                type="button"
                onClick={() => {
                  resetFilters();
                  setMobileFilterOpen(false);
                }}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-center text-xs transition-colors cursor-pointer"
              >
                Reset All
              </button>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-center text-xs shadow-md transition-colors cursor-pointer"
              >
                View Products
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
    </div>
  );
};

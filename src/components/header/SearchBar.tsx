import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useShop } from '../../context/ShopContext';
import { getProductSlug } from '../../utils/slugify';
import { Product } from '../../types';
import {
  Search,
  X,
  Package,
} from 'lucide-react';

interface SearchBarProps {
  variant?: 'desktop' | 'mobile';
  onSearchSubmitted?: () => void;
  autoFocus?: boolean;
}

// Bengali & English Phonetic / Transliteration Synonyms for Bangladeshi E-Commerce
const SEARCH_SYNONYMS: Record<string, string[]> = {
  ghori: ['watch', 'smartwatch', 'smart watch'],
  gori: ['watch', 'smartwatch'],
  watch: ['ghori', 'smartwatch', 'smart watch'],
  smartwatch: ['watch', 'ghori'],
  headphone: ['earbuds', 'earphone', 'tws', 'airpod', 'airpods', 'headset'],
  earbuds: ['headphone', 'earphone', 'tws', 'airpod'],
  earphone: ['earbuds', 'headphone', 'tws'],
  tws: ['earbuds', 'headphone', 'airpod', 'airpods'],
  airpod: ['earbuds', 'headphone', 'tws'],
  airpods: ['earbuds', 'headphone', 'tws'],
  charger: ['adapter', 'charging', 'cable', 'power'],
  adapter: ['charger', 'charging', 'power'],
  cable: ['charger', 'charging', 'wire', 'cable'],
  mobile: ['phone', 'smartphone', 'stand', 'holder'],
  phone: ['mobile', 'smartphone', 'holder', 'stand'],
  alo: ['light', 'lamp', 'rgb', 'led'],
  light: ['lamp', 'rgb', 'led', 'alo'],
  lamp: ['light', 'alo', 'rgb', 'led'],
  speaker: ['sound', 'audio', 'soundbar'],
  sound: ['speaker', 'audio', 'soundbar'],
  powerbank: ['battery', 'power bank', 'charger'],
  battery: ['powerbank', 'power bank'],
  chiruni: ['comb', 'hair comb', 'চিরুনি'],
  comb: ['chiruni', 'চিরুনি', 'hair comb'],
  চিরুনি: ['comb', 'chiruni'],
};

export const SearchBar: React.FC<SearchBarProps> = ({
  onSearchSubmitted,
  autoFocus = false,
}) => {
  const {
    products,
    filterState,
    setFilterState,
    setActiveTab,
    openProductDetail,
  } = useShop();

  const [searchInput, setSearchInput] = useState(filterState.searchQuery || '');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [isFocused, setIsFocused] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync external search query state
  useEffect(() => {
    setSearchInput(filterState.searchQuery || '');
  }, [filterState.searchQuery]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSelectedIndex(-1);
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  // Auto focus if requested
  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const query = searchInput.trim().toLowerCase();
  const searchTokens = useMemo(() => query.split(/\s+/).filter(Boolean), [query]);

  // High-accuracy live product search prioritizing admin upload tags and product words (min 2 characters)
  const searchResults: Product[] = useMemo(() => {
    if (!query || query.length < 2) return [];

    const scored = products
      .filter((p) => !p.isDeleted && (p.productStatus || 'active') === 'active')
      .map((p) => {
        let score = 0;
        const pName = (p.name || '').toLowerCase();
        const pWords = pName.split(/[\s\-_,./\(\)]+/).filter(Boolean);
        const pCat = (p.category || '').toLowerCase();
        const pCatWords = pCat.split(/[\s\-_,./\(\)]+/).filter(Boolean);
        const pBrand = (p.brand || '').toLowerCase();
        const pSku = (p.sku || '').toLowerCase();
        const pTags = Array.isArray(p.tags) ? p.tags.map((t) => String(t || '').toLowerCase()) : [];

        // Check that every token matches in a meaningful way
        const allMatched = searchTokens.every((token) => {
          const synonyms = [token, ...(SEARCH_SYNONYMS[token] || [])];
          return synonyms.some((syn) => {
            let matched = false;

            // 1. Tag matches (keywords entered by admin during product upload)
            for (const tag of pTags) {
              if (tag === syn) {
                score += 150;
                matched = true;
              } else if (tag.startsWith(syn)) {
                score += 100;
                matched = true;
              } else {
                const tagWords = tag.split(/[\s\-_,./\(\)]+/).filter(Boolean);
                if (tagWords.some((tw) => tw.startsWith(syn))) {
                  score += 80;
                  matched = true;
                } else if (syn.length >= 4 && tag.includes(syn)) {
                  score += 50;
                  matched = true;
                }
              }
            }

            // 2. Product Name matches (exact, prefix, word prefix, phrase)
            if (pName === syn) {
              score += 150;
              matched = true;
            } else if (pName.startsWith(syn)) {
              score += 110;
              matched = true;
            } else if (pWords.some((w) => w === syn)) {
              score += 90;
              matched = true;
            } else if (pWords.some((w) => w.startsWith(syn))) {
              score += 75;
              matched = true;
            } else if (syn.length >= 3 && pName.includes(syn)) {
              score += 50;
              matched = true;
            }

            // 3. Category matches
            if (pCat === syn) {
              score += 60;
              matched = true;
            } else if (pCatWords.some((cw) => cw.startsWith(syn))) {
              score += 40;
              matched = true;
            }

            // 4. Brand & SKU
            if (pBrand && pBrand.startsWith(syn)) {
              score += 40;
              matched = true;
            }
            if (pSku && pSku.startsWith(syn)) {
              score += 50;
              matched = true;
            }

            return matched;
          });
        });

        if (!allMatched) return null;

        // E-Commerce conversion bonus (best sellers & available stock rank higher)
        if (pName.includes(query)) score += 30;
        if (p.isBestSeller) score += 10;
        if (p.isTrending) score += 5;
        if (p.stockQuantity > 0) score += 10;

        return { product: p, score };
      })
      .filter(Boolean) as { product: Product; score: number }[];

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 10).map((s) => s.product);
  }, [products, query, searchTokens]);

  const totalResultsCount = useMemo(() => {
    if (!query || query.length < 2) return 0;
    return products.filter((p) => {
      if (p.isDeleted || (p.productStatus || 'active') !== 'active') return false;
      const pName = (p.name || '').toLowerCase();
      const pWords = pName.split(/[\s\-_,./\(\)]+/).filter(Boolean);
      const pCat = (p.category || '').toLowerCase();
      const pCatWords = pCat.split(/[\s\-_,./\(\)]+/).filter(Boolean);
      const pBrand = (p.brand || '').toLowerCase();
      const pSku = (p.sku || '').toLowerCase();
      const pTags = Array.isArray(p.tags) ? p.tags.map((t) => String(t || '').toLowerCase()) : [];

      return searchTokens.every((token) => {
        const synonyms = [token, ...(SEARCH_SYNONYMS[token] || [])];
        return synonyms.some((syn) => {
          // 1. Tag matches
          for (const tag of pTags) {
            if (tag === syn || tag.startsWith(syn)) return true;
            const tagWords = tag.split(/[\s\-_,./\(\)]+/).filter(Boolean);
            if (tagWords.some((tw) => tw.startsWith(syn))) return true;
            if (syn.length >= 4 && tag.includes(syn)) return true;
          }

          // 2. Product Name matches
          if (pName === syn || pName.startsWith(syn)) return true;
          if (pWords.some((w) => w === syn || w.startsWith(syn))) return true;
          if (syn.length >= 3 && pName.includes(syn)) return true;

          // 3. Category matches
          if (pCat === syn || pCatWords.some((cw) => cw.startsWith(syn))) return true;

          // 4. Brand & SKU
          if (pBrand && pBrand.startsWith(syn)) return true;
          if (pSku && pSku.startsWith(syn)) return true;

          return false;
        });
      });
    }).length;
  }, [products, query, searchTokens]);

  const executeSearch = (searchText: string) => {
    const textToSearch = searchText.trim();
    if (!textToSearch) return;

    setFilterState((prev) => ({
      ...prev,
      searchQuery: textToSearch,
      category: 'All',
      onlyFlashSale: false,
      onlyTrending: false,
      onlyBestSeller: false,
    }));
    setActiveTab('shop');
    setIsOpen(false);
    setSelectedIndex(-1);
    if (inputRef.current) {
      inputRef.current.blur();
    }
    if (onSearchSubmitted) {
      onSearchSubmitted();
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIndex >= 0 && searchResults[selectedIndex]) {
      const selectedProd = searchResults[selectedIndex];
      openProductDetail(selectedProd);
      setIsOpen(false);
      if (onSearchSubmitted) onSearchSubmitted();
      return;
    }
    executeSearch(searchInput);
  };

  const handleSelectProduct = (product: Product, e?: React.MouseEvent) => {
    if (e && (e.ctrlKey || e.metaKey)) return;
    if (e) e.preventDefault();
    openProductDetail(product);
    setIsOpen(false);
    setSelectedIndex(-1);
    if (onSearchSubmitted) {
      onSearchSubmitted();
    }
  };

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        if (query.length >= 2) setIsOpen(true);
      }
      return;
    }

    if (searchResults.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev < searchResults.length - 1 ? prev + 1 : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : searchResults.length - 1));
      }
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      setSelectedIndex(-1);
    }
  };

  // Calculate price display (single price or variant price range like reference image)
  const getPriceDisplay = (product: Product) => {
    if (product.variants && product.variants.length > 0) {
      const variantPrices = product.variants
        .map((v) => v.price)
        .filter((pr): pr is number => typeof pr === 'number' && pr > 0);
      if (variantPrices.length > 0) {
        const minPrice = Math.min(...variantPrices, product.salePrice);
        const maxPrice = Math.max(...variantPrices, product.salePrice);
        if (minPrice < maxPrice) {
          return `৳${minPrice.toLocaleString()} - ৳${maxPrice.toLocaleString()}`;
        }
      }
    }
    return `৳${product.salePrice.toLocaleString()}`;
  };

  // Highlight query term in product title (clean colored text matching reference)
  const highlightMatch = (text: string, highlight: string) => {
    const term = highlight.trim();
    if (!term || term.length < 2) return text;
    const parts = text.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
    return (
      <span>
        {parts.map((part, i) =>
          part.toLowerCase() === term.toLowerCase() ? (
            <span key={i} className="text-blue-600 font-bold">
              {part}
            </span>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
      </span>
    );
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Search Input Form - Clean Professional E-Commerce Pill with Circular Light-Brand Button */}
      <form
        role="search"
        action="/shop"
        method="GET"
        onSubmit={handleFormSubmit}
        className={`group relative flex items-center w-full h-[40px] sm:h-[42px] rounded-full border bg-white pl-3.5 sm:pl-4 pr-1 sm:pr-1 transition-all duration-200 ${
          isFocused || (isOpen && query.length >= 2)
            ? 'border-blue-600 ring-2 ring-blue-500/20 hover:border-blue-600'
            : 'border-slate-300 hover:border-slate-400 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:hover:border-blue-600'
        }`}
      >
        {/* Text Input Wrapper */}
        <div className="flex-1 flex items-center min-w-0 bg-transparent h-full mr-2">
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            role="searchbox"
            name="q"
            id="storefront-search-input"
            aria-label="Search all products, brands and accessories"
            aria-autocomplete="list"
            aria-expanded={isOpen && query.length >= 2}
            value={searchInput}
            onChange={(e) => {
              const val = e.target.value;
              setSearchInput(val);
              if (val.trim().length >= 2) {
                setIsOpen(true);
              } else {
                setIsOpen(false);
              }
              setSelectedIndex(-1);
            }}
            onFocus={() => {
              setIsFocused(true);
              if (searchInput.trim().length >= 2) setIsOpen(true);
            }}
            onBlur={(e) => {
              if (!containerRef.current?.contains(e.relatedTarget as Node)) {
                setIsFocused(false);
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search products..."
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck="false"
            className="w-full bg-transparent text-slate-900 text-sm font-medium h-full focus:outline-none placeholder:text-slate-400 min-w-0 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden [&::-ms-clear]:hidden"
          />

          {/* Clear Button */}
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setIsOpen(false);
                setSelectedIndex(-1);
                inputRef.current?.focus();
              }}
              className="p-1 mr-1 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              title="Clear search"
              aria-label="Clear search query"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Right Search Submit Button - Perfectly Centered Solid Vibrant Blue Circle */}
        <button
          type="submit"
          className="w-[32px] h-[32px] sm:w-[34px] sm:h-[34px] rounded-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white flex items-center justify-center p-0 transition-all cursor-pointer shrink-0 group/searchbtn"
          title="Search"
          aria-label="Submit search"
        >
          <Search className="w-4 h-4 sm:w-[17px] sm:h-[17px] text-white stroke-[2.5] ml-[1.2px] mt-[0.5px] transition-transform duration-150 group-hover/searchbtn:scale-105" />
        </button>
      </form>

      {/* Live Search Dropdown - Clean & Elegant Reference Style */}
      {isOpen && query.length >= 2 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-200/90 overflow-hidden z-50 animate-in fade-in slide-in-from-top-1 duration-150">
          {/* Result Count Header - Matching Reference (No harsh border, clean text) */}
          <div className="px-4 pt-3 pb-2 text-xs sm:text-[13px] text-slate-500 font-normal select-none">
            {searchResults.length > 0 ? (
              <span>
                Found <strong className="text-slate-700 font-semibold">{totalResultsCount}</strong>{' '}
                {totalResultsCount === 1 ? 'result' : 'results'} for &ldquo;
                <strong className="text-blue-600 font-bold">{searchInput}</strong>&rdquo;
              </span>
            ) : (
              <span>
                No results found for &ldquo;<strong className="text-blue-600 font-bold">{searchInput}</strong>&rdquo;
              </span>
            )}
          </div>

          {/* Product Results List */}
          {searchResults.length > 0 ? (
            <div className="max-h-[380px] sm:max-h-[420px] overflow-y-auto px-3 pb-3 space-y-2">
              {searchResults.map((product, index) => {
                const isSelected = selectedIndex === index;
                const priceDisplay = getPriceDisplay(product);
                const hasDiscount = product.regularPrice > product.salePrice;

                return (
                  <a
                    key={product.id}
                    href={`/product/${getProductSlug(product)}`}
                    onClick={(e) => handleSelectProduct(product, e)}
                    className={`flex items-center gap-3 p-2.5 sm:p-3 rounded-xl transition-all no-underline text-inherit cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/90 border border-blue-200 shadow-2xs'
                        : 'bg-[#f8fafc] hover:bg-slate-100/90 border border-slate-100 hover:border-slate-200/80'
                    }`}
                  >
                    {/* Thumbnail in Clean White Box */}
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg bg-white border border-slate-200/90 p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                      {product.images && product.images[0] ? (
                        <img
                          src={product.images[0]}
                          alt={product.name}
                          className="w-full h-full object-contain"
                          loading="lazy"
                        />
                      ) : (
                        <Package className="w-5 h-5 text-slate-400" />
                      )}
                    </div>

                    {/* Details: Title & Price Only (Matching Reference) */}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs sm:text-[13px] font-semibold text-slate-900 line-clamp-2 leading-snug">
                        {highlightMatch(product.name, searchInput)}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs sm:text-[13px] font-bold text-blue-600">
                          {priceDisplay}
                        </span>
                        {hasDiscount && (
                          <span className="text-[11px] sm:text-xs text-slate-500 line-through font-normal">
                            ৳{product.regularPrice.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </a>
                );
              })}

              {/* View All Results Button */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => executeSearch(searchInput)}
                  className="w-full py-2 text-center text-xs font-semibold text-blue-600 hover:text-blue-700 hover:bg-blue-50/60 rounded-xl transition-all cursor-pointer"
                >
                  View all {totalResultsCount} results for &ldquo;{searchInput}&rdquo; &rarr;
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center text-slate-500 text-xs space-y-2">
              <p className="font-semibold text-slate-700 text-sm">
                No products found for &ldquo;{searchInput}&rdquo;
              </p>
              <p className="text-slate-400 text-xs">
                Check for spelling or try general keywords like &ldquo;watch&rdquo;, &ldquo;earbuds&rdquo;, &ldquo;charger&rdquo;, &ldquo;comb&rdquo;.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

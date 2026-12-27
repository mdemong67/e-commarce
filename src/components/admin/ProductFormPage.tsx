import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useShop } from '../../context/ShopContext';
import { Product, ProductVariant, BrandItem, ProductAttribute } from '../../types';
import { uploadImageToCdn, uploadMultipleImagesToCdn, uploadVideoToCdn } from '../../utils/imageUpload';
import { getApiUrl, getAdminAuthHeaders } from '../../utils/api';
import { ProductVideoPlayer } from '../common/ProductVideoPlayer';
import { renderRichDescription, PRODUCT_PROSE_CLASS, stripHtmlToText } from '../../utils/productDescription';
import {
  sanitizeProductRichHtml,
  escapeHtmlText,
  isSafeCatalogAssetUrl,
  isSafeCatalogLinkUrl,
} from '../../utils/catalogValidation';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import { calculateDiscountPercentage } from '../../utils/discount';
import { slugify } from '../../utils/slugify';
import {
  Sparkles,
  UploadCloud,
  Image as ImageIcon,
  Video,
  Trash2,
  Copy,
  Plus,
  Zap,
  Flame,
  Award,
  Package,
  PackagePlus,
  Globe,
  DollarSign,
  Layers,
  RefreshCw,
  CheckCircle2,
  FileText,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Eraser,
  Link as LinkIcon,
  Loader2,
  Smile,
  X,
  Truck,
  ShieldCheck,
  Wand2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Table as TableIcon,
  Maximize2,
  Minimize2,
  Minus,
  Code2,
  HelpCircle,
  ChevronDown,
  Check,
  ExternalLink,
} from 'lucide-react';

interface ProductFormPageProps {
  initialProduct?: Product | null;
  onBack?: () => void;
  onSuccess?: () => void;
}

const EMOJI_CATEGORIES = [
  { id: 'all', name: 'All' },
  { id: 'highlights', name: '🔥 Highlights' },
  { id: 'delivery', name: '🚚 Trust & Delivery' },
  { id: 'gadgets', name: '📱 Gadgets' },
  { id: 'pointers', name: '👉 Pointers' },
] as const;

const COLOR_SPECTRUM_SWATCHES = [
  // Row 1: Grayscale ramp (Black to White)
  { color: '#000000', name: 'Black' },
  { color: '#374151', name: 'Dark Gray' },
  { color: '#4b5563', name: 'Charcoal' },
  { color: '#6b7280', name: 'Slate Gray' },
  { color: '#9ca3af', name: 'Medium Gray' },
  { color: '#d1d5db', name: 'Light Gray' },
  { color: '#e5e7eb', name: 'Very Light Gray' },
  { color: '#ffffff', name: 'White' },

  // Row 2: Pure Spectrum Hues
  { color: '#ff0000', name: 'Red' },
  { color: '#ff9900', name: 'Orange' },
  { color: '#ffff00', name: 'Yellow' },
  { color: '#00ff00', name: 'Lime' },
  { color: '#00ffff', name: 'Cyan' },
  { color: '#0000ff', name: 'Blue' },
  { color: '#9900ff', name: 'Purple' },
  { color: '#ff00ff', name: 'Magenta' },

  // Row 3: Super Light Pastel Tints
  { color: '#fee2e2', name: 'Pale Red' },
  { color: '#ffedd5', name: 'Pale Orange' },
  { color: '#fef9c3', name: 'Pale Yellow' },
  { color: '#dcfce7', name: 'Pale Green' },
  { color: '#cffafe', name: 'Pale Cyan' },
  { color: '#dbeafe', name: 'Pale Blue' },
  { color: '#f3e8ff', name: 'Pale Purple' },
  { color: '#fce7f3', name: 'Pale Pink' },

  // Row 4: Soft Pastel Tints
  { color: '#fca5a5', name: 'Soft Red' },
  { color: '#fed7aa', name: 'Soft Orange' },
  { color: '#fef08a', name: 'Soft Yellow' },
  { color: '#bbf7d0', name: 'Soft Green' },
  { color: '#a5f3fc', name: 'Soft Cyan' },
  { color: '#bfdbfe', name: 'Soft Blue' },
  { color: '#e9d5ff', name: 'Soft Purple' },
  { color: '#fbcfe8', name: 'Soft Pink' },

  // Row 5: Medium Bright Tones
  { color: '#f87171', name: 'Medium Red' },
  { color: '#fb923c', name: 'Medium Orange' },
  { color: '#fde047', name: 'Medium Yellow' },
  { color: '#86efac', name: 'Medium Green' },
  { color: '#67e8f9', name: 'Medium Cyan' },
  { color: '#60a5fa', name: 'Medium Blue' },
  { color: '#c084fc', name: 'Medium Purple' },
  { color: '#f472b6', name: 'Medium Pink' },

  // Row 6: Deep Saturated Tones
  { color: '#dc2626', name: 'Deep Red' },
  { color: '#ea580c', name: 'Deep Orange' },
  { color: '#ca8a04', name: 'Deep Gold' },
  { color: '#16a34a', name: 'Deep Green' },
  { color: '#0891b2', name: 'Deep Cyan' },
  { color: '#1d4ed8', name: 'Deep Blue' },
  { color: '#7e22ce', name: 'Deep Purple' },
  { color: '#db2777', name: 'Deep Pink' },

  // Row 7: Dark Shades
  { color: '#991b1b', name: 'Dark Red' },
  { color: '#9a3412', name: 'Dark Orange' },
  { color: '#854d0e', name: 'Dark Amber' },
  { color: '#166534', name: 'Dark Green' },
  { color: '#155e75', name: 'Dark Teal' },
  { color: '#1e40af', name: 'Dark Blue' },
  { color: '#581c87', name: 'Dark Purple' },
  { color: '#9d174d', name: 'Dark Berry' },

  // Row 8: Deep Shadow Shades
  { color: '#450a0a', name: 'Maroon' },
  { color: '#431407', name: 'Rust' },
  { color: '#422006', name: 'Bronze' },
  { color: '#052e16', name: 'Evergreen' },
  { color: '#082f49', name: 'Midnight Cyan' },
  { color: '#172554', name: 'Midnight Blue' },
  { color: '#3b0764', name: 'Deep Plum' },
  { color: '#500724', name: 'Wine' },
];
const TEXT_COLOR_PALETTE = COLOR_SPECTRUM_SWATCHES;

const HIGHLIGHT_PALETTE = [
  { color: 'transparent', name: 'None / Remove' },
  { color: '#fef08a', name: 'Soft Yellow' },
  { color: '#fde047', name: 'Bright Yellow' },
  { color: '#fed7aa', name: 'Peach' },
  { color: '#fecdd3', name: 'Soft Pink' },
  { color: '#fbcfe8', name: 'Rose' },
  { color: '#ddd6fe', name: 'Lavender' },
  { color: '#e0e7ff', name: 'Soft Indigo' },
  { color: '#bae6fd', name: 'Sky Blue' },
  { color: '#bbf7d0', name: 'Mint Green' },
  { color: '#a7f3d0', name: 'Light Emerald' },
  { color: '#fef9c3', name: 'Pale Cream' },
  { color: '#ffedd5', name: 'Warm Apricot' },
  { color: '#f1f5f9', name: 'Slate Gray' },
];

const normalizeHexColor = (input: string, fallback: string = '#000000'): string => {
  const clean = (input || '').replace(/[^0-9a-fA-F]/g, '');
  if (clean.length === 6) {
    return `#${clean.toLowerCase()}`;
  }
  if (clean.length === 3) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toLowerCase();
  }
  if (clean.length > 0) {
    return `#${clean.padEnd(6, '0').slice(0, 6)}`.toLowerCase();
  }
  return fallback.toLowerCase();
};

const EMOJI_COLLECTIONS: Record<string, string[]> = {
  highlights: [
    '🔥', '✨', '⚡', '💯', '🌟', '💎', '🎁', '🏷️', '🚀', '🎯',
    '👑', '💥', '🏆', '🥇', '🛍️', '🎉', '🤩', '😍', '💫', '☀️',
    '❤️', '💖', '🌈', '🔥'
  ],
  delivery: [
    '✅', '✔️', '🛡️', '📦', '🚚', '🛵', '🔒', '💳', '💰', '📞',
    '🕒', '📍', '🌿', '🌎', '🤝', '🧾', '⏳', '🏠', '✈️', '🆓'
  ],
  gadgets: [
    '📱', '💻', '🎧', '🔌', '🔋', '📷', '⌚', '🔊', '🎮', '💡',
    '⚙️', '📺', '🖥️', '🖱️', '⌨️', '🎙️', '📡', '🔦', '🤖', '🖨️'
  ],
  pointers: [
    '👉', '➡️', '⭐', '👍', '👌', '👏', '📌', '🔹', '🔸', '🔺',
    '🔻', '🔘', '⚪', '⚫', '➕', '💬', '🔔', '📢', '❓', '❗'
  ],
};

export const ProductFormPage: React.FC<ProductFormPageProps> = ({
  initialProduct,
  onBack,
  onSuccess,
}) => {
  const { products, addProduct, updateProduct, categories, settings, showToast, refreshData, can } = useShop();

  const isEditMode = Boolean(initialProduct && initialProduct.id);
  const canSubmitProduct = can('products', isEditMode ? 'edit' : 'create');
  const canEditStock = !isEditMode || can('stock', 'edit') || can('stock', 'create');
  const [confirmReplaceVariantsOpen, setConfirmReplaceVariantsOpen] = useState(false);

  // Helper to generate unique, auto-incremented SKU codes
  const generateSKUCode = (categoryName = '', productName = '', existingList: Product[] = []): string => {
    let prefix = 'PROD';
    const text = (categoryName + ' ' + productName).toLowerCase();

    if (text.includes('humidifier') || text.includes('diffuser')) prefix = 'HUM';
    else if (text.includes('earbud') || text.includes('headphone') || text.includes('audio')) prefix = 'EAR';
    else if (text.includes('projector') || text.includes('laser')) prefix = 'PROJ';
    else if (text.includes('watch') || text.includes('clock') || text.includes('smartwatch')) prefix = 'WAT';
    else if (text.includes('juicer') || text.includes('kitchen') || text.includes('blender')) prefix = 'KIT';
    else if (text.includes('charger') || text.includes('power') || text.includes('adapter')) prefix = 'CHG';
    else if (text.includes('bag') || text.includes('backpack') || text.includes('wallet')) prefix = 'BAG';
    else if (text.includes('beauty') || text.includes('skin') || text.includes('facial') || text.includes('scrubber')) prefix = 'BEA';
    else if (text.includes('gimbal') || text.includes('stabilizer') || text.includes('tripod')) prefix = 'GIM';
    else if (text.includes('speaker') || text.includes('soundbar')) prefix = 'SPK';
    else if (text.includes('fan') || text.includes('cooling')) prefix = 'FAN';
    else if (text.includes('gift') || text.includes('mirror') || text.includes('toy')) prefix = 'GIF';
    else if (text.includes('gadget') || text.includes('smart')) prefix = 'GAD';
    else if (text.includes('home') || text.includes('decor') || text.includes('lifestyle')) prefix = 'HOME';
    else if (categoryName.trim()) {
      const cleanCat = categoryName.replace(/[^a-zA-Z]/g, '').toUpperCase();
      if (cleanCat.length >= 3) prefix = cleanCat.substring(0, 4);
    }

    const existingSkus = new Set(
      (existingList || [])
        .map((p) => (p.sku || '').toUpperCase().trim())
        .filter(Boolean)
    );

    const prefixRegex = new RegExp(`^UD-${prefix}-(\\d+)`, 'i');
    let maxNumForPrefix = 0;

    (existingList || []).forEach((p) => {
      const sku = (p.sku || '').trim();
      const match = sku.match(prefixRegex);
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNumForPrefix) {
          maxNumForPrefix = num;
        }
      }
    });

    let nextNum = maxNumForPrefix > 0 ? maxNumForPrefix + 1 : (existingList.length || 0) + 1;
    let candidateSku = `UD-${prefix}-${String(nextNum).padStart(3, '0')}`;

    while (existingSkus.has(candidateSku)) {
      nextNum++;
      candidateSku = `UD-${prefix}-${String(nextNum).padStart(3, '0')}`;
    }

    return candidateSku;
  };

  // Base Form State
  const lastLoadedIdRef = useRef<string | null>(null);
  const isSkuManuallyEditedRef = useRef<boolean>(Boolean(initialProduct && initialProduct.id));
  const hasUserEditedOrderRef = useRef<boolean>(Boolean(initialProduct && initialProduct.id));
  const [form, setForm] = useState<Partial<Product>>(() => {
    if (initialProduct) {
      const hasFreeDel = Boolean(
        initialProduct.isFreeDelivery ||
        initialProduct.isFreeShipping ||
        (Array.isArray(initialProduct.tags) && initialProduct.tags.includes('free-delivery'))
      );
      return {
        ...initialProduct,
        brand: initialProduct.brand || '',
        displayOrder:
          initialProduct.displayOrder !== undefined && initialProduct.displayOrder !== null
            ? Math.max(1, Number(initialProduct.displayOrder))
            : 1,
        shortDescription: initialProduct.shortDescription || '',
        images: initialProduct.images || [],
        productStatus: initialProduct.productStatus || 'active',
        isFreeDelivery: hasFreeDel,
        isFreeShipping: hasFreeDel,
      };
    }
    return {
      name: '',
      brand: '',
      displayOrder: products.filter((p) => !p.isDeleted).length + 1,
      category: '',
      subcategory: '',
      sku: generateSKUCode('', '', products),
      barcode: '',
      regularPrice: 0,
      salePrice: 0,
      costPrice: 0,
      discountPercentage: 0,
      stockQuantity: 0,
      lowStockThreshold: 5,
      images: [],
      videoUrl: '',
      shortDescription: '',
      fullDescription: '',
      productStatus: 'active',
      isFlashSale: false,
      isTrending: false,
      isBestSeller: false,
      isFeatured: false,
      isFreeDelivery: false,
      isFreeShipping: false,
      requireAdvanceDelivery: false,
      advanceDeliveryAmount: 120,
      seoTitle: '',
      seoDescription: '',
      seoKeywords: [],
    };
  });

  // Extended states
  const [featuresInput, setFeaturesInput] = useState<string>(() => {
    return initialProduct?.features && Array.isArray(initialProduct.features)
      ? initialProduct.features.join('\n')
      : '';
  });

  const [specPairs, setSpecPairs] = useState<{ id: string; key: string; value: string }[]>(() => {
    if (!initialProduct?.specifications) return [];
    if (Array.isArray(initialProduct.specifications)) {
      return (initialProduct.specifications as any[]).map((s, idx) => ({
        id: `spec-${idx}-${Date.now()}`,
        key: typeof s === 'object' && s !== null ? String(s.key || s.name || '') : `Spec ${idx + 1}`,
        value: typeof s === 'object' && s !== null ? String(s.value || s.val || '') : String(s),
      }));
    } else if (typeof initialProduct.specifications === 'object') {
      return Object.entries(initialProduct.specifications).map(([k, v], idx) => ({
        id: `spec-${idx}-${Date.now()}`,
        key: k,
        value: String(v),
      }));
    }
    return [];
  });

  const [tagsInput, setTagsInput] = useState<string>(() => {
    return initialProduct?.tags && Array.isArray(initialProduct.tags)
      ? initialProduct.tags.join(', ')
      : '';
  });

  const [colorsInput, setColorsInput] = useState<string>(() => {
    return initialProduct?.colors && Array.isArray(initialProduct.colors)
      ? initialProduct.colors.join(', ')
      : '';
  });

  const [sizesInput, setSizesInput] = useState<string>(() => {
    return initialProduct?.sizes && Array.isArray(initialProduct.sizes)
      ? initialProduct.sizes.join(', ')
      : '';
  });

  const [registeredBrands, setRegisteredBrands] = useState<BrandItem[]>([]);
  const [catalogAttributes, setCatalogAttributes] = useState<ProductAttribute[]>([]);

  useEffect(() => {
    let cancelled = false;
    const loadCatalogMeta = async () => {
      try {
        const [brandsRes, attrsRes] = await Promise.all([
          fetch(getApiUrl('/api/admin/brands'), { headers: getAdminAuthHeaders() }),
          fetch(getApiUrl('/api/admin/attributes'), { headers: getAdminAuthHeaders() })
        ]);
        if (cancelled) return;
        if (brandsRes.ok) {
          const brandsData = await brandsRes.json();
          if (Array.isArray(brandsData)) setRegisteredBrands(brandsData);
        }
        if (attrsRes.ok) {
          const attrsData = await attrsRes.json();
          if (Array.isArray(attrsData)) setCatalogAttributes(attrsData);
        }
      } catch {
        // Non-blocking: manual brand/color/size entry always remains available
      }
    };
    loadCatalogMeta();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleQuickOptionValue = (currentInput: string, optionLabel: string): string => {
    const trimmedTarget = optionLabel.trim();
    if (!trimmedTarget) return currentInput;
    const items = currentInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const existsIndex = items.findIndex((item) => item.toLowerCase() === trimmedTarget.toLowerCase());
    if (existsIndex >= 0) {
      items.splice(existsIndex, 1);
    } else {
      items.push(trimmedTarget);
    }
    return items.join(', ');
  };

  const [variants, setVariants] = useState<ProductVariant[]>(() => {
    if (initialProduct?.variants && Array.isArray(initialProduct.variants)) {
      return initialProduct.variants;
    }
    if (initialProduct?.variations && Array.isArray(initialProduct.variations)) {
      return initialProduct.variations as any;
    }
    return [];
  });

  // SEO specific states
  const [seoTitle, setSeoTitle] = useState<string>(initialProduct?.seoTitle || '');
  const [seoDescription, setSeoDescription] = useState<string>(initialProduct?.seoDescription || '');
  const [seoKeywordsInput, setSeoKeywordsInput] = useState<string>(() => {
    return initialProduct?.seoKeywords && Array.isArray(initialProduct.seoKeywords)
      ? initialProduct.seoKeywords.join(', ')
      : '';
  });
  const [customSlug, setCustomSlug] = useState<string>(initialProduct?.slug || '');
  const [isSlugLocked, setIsSlugLocked] = useState<boolean>(Boolean(initialProduct?.slug));

  // Media & editor states
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [activeMediaTab, setActiveMediaTab] = useState<'images' | 'video'>('images');
  const [descTab, setDescTab] = useState<'edit' | 'preview'>('edit');
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [uploadProgressPercent, setUploadProgressPercent] = useState<number>(0);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [pendingUploads, setPendingUploads] = useState<{ id: string; url: string; name: string }[]>([]);
  const [activeVariantPickerId, setActiveVariantPickerId] = useState<string | null>(null);
  const [uploadingVariantId, setUploadingVariantId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Emoji & Rich Text Editor states (Full Description)
  type EditorMenu = 'magic' | 'color' | 'align' | 'table' | 'link' | 'image' | 'video' | 'emoji' | 'help' | null;
  const [activeEditorMenu, setActiveEditorMenu] = useState<EditorMenu>(null);
  const [isCodeView, setIsCodeView] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [editorAlign, setEditorAlign] = useState<'left' | 'center' | 'right' | 'justify'>('left');
  const [colorTab, setColorTab] = useState<'text' | 'bg'>('text');
  const [customTextColor, setCustomTextColor] = useState('#1e293b');
  const [customBgColor, setCustomBgColor] = useState('#fef08a');
  const [tableHover, setTableHover] = useState<{ rows: number; cols: number }>({ rows: 0, cols: 0 });
  const [customTableRows, setCustomTableRows] = useState<number>(4);
  const [customTableCols, setCustomTableCols] = useState<number>(6);
  const [linkModalUrl, setLinkModalUrl] = useState('');
  const [linkModalText, setLinkModalText] = useState('');
  const [linkOpenNewTab, setLinkOpenNewTab] = useState(true);
  const [editorImageUrlInput, setEditorImageUrlInput] = useState('');
  const [isUploadingEditorImage, setIsUploadingEditorImage] = useState(false);
  const [editorVideoUrlInput, setEditorVideoUrlInput] = useState('');

  // Active Table In-Editor Controls & Inspection State
  interface ActiveTableInfo {
    table: HTMLTableElement;
    cell: HTMLTableCellElement | null;
    colIndex: number;
    rowIndex: number;
    colCount: number;
    rowCount: number;
    colWidthPx: number;
    rowHeightPx: number;
    tableRect: { top: number; left: number; width: number; height: number; bottom: number };
    cellRect: { top: number; left: number; width: number; height: number } | null;
    colBounds: Array<{ idx: number; rightX: number; width: number }>;
  }
  const [activeTableInfo, setActiveTableInfo] = useState<ActiveTableInfo | null>(null);
  const activeTableRef = useRef<ActiveTableInfo | null>(null);
  activeTableRef.current = activeTableInfo;

  const [emojiCategory, setEmojiCategory] = useState<string>('all');
  const editorToolbarRef = useRef<HTMLDivElement>(null);
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const editorImageFileInputRef = useRef<HTMLInputElement>(null);

  const handleExitFullscreen = () => {
    setIsFullscreen(false);
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {}
  };

  const toggleFullscreen = () => {
    if (!isFullscreen) {
      if (editorRef.current) {
        setForm((prev) => ({ ...prev, fullDescription: editorRef.current?.innerHTML }));
      }
      setIsFullscreen(true);
      try {
        if (editorContainerRef.current?.requestFullscreen) {
          editorContainerRef.current.requestFullscreen().catch(() => {});
        }
      } catch {}
    } else {
      handleExitFullscreen();
    }
  };

  // Prevent background scrolling and sync with browser fullscreen state
  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        setIsFullscreen(false);
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [isFullscreen]);

  // Short Description Rich Editor State & Controls
  type ShortEditorMenu = 'color' | 'align' | 'link' | 'emoji' | null;
  const [activeShortMenu, setActiveShortMenu] = useState<ShortEditorMenu>(null);
  const [isShortCodeView, setIsShortCodeView] = useState(false);
  const [shortAlign, setShortAlign] = useState<'left' | 'center' | 'right' | 'justify'>('left');
  const [shortColorTab, setShortColorTab] = useState<'text' | 'bg'>('text');
  const [shortCustomTextColor, setShortCustomTextColor] = useState('#1e293b');
  const [shortCustomBgColor, setShortCustomBgColor] = useState('#fef08a');
  const [shortLinkModalUrl, setShortLinkModalUrl] = useState('');
  const [shortLinkModalText, setShortLinkModalText] = useState('');
  const [shortLinkOpenNewTab, setShortLinkOpenNewTab] = useState(true);
  const [shortEmojiCategory, setShortEmojiCategory] = useState<string>('all');

  const shortEditorRef = useRef<HTMLDivElement>(null);
  const shortToolbarRef = useRef<HTMLDivElement>(null);
  const shortSavedRangeRef = useRef<Range | null>(null);

  // Close active editor menu on click outside or escape key
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (editorToolbarRef.current && !editorToolbarRef.current.contains(e.target as Node)) {
        setActiveEditorMenu(null);
      }
      if (shortToolbarRef.current && !shortToolbarRef.current.contains(e.target as Node)) {
        setActiveShortMenu(null);
      }
      const target = e.target as HTMLElement | null;
      if (
        editorRef.current &&
        !editorRef.current.contains(target as Node) &&
        !target?.closest('.table-controls-overlay')
      ) {
        setActiveTableInfo(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeEditorMenu !== null) {
          setActiveEditorMenu(null);
        } else if (activeShortMenu !== null) {
          setActiveShortMenu(null);
        } else if (activeTableRef.current !== null) {
          setActiveTableInfo(null);
        } else if (isFullscreen) {
          handleExitFullscreen();
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeEditorMenu, activeShortMenu, isFullscreen]);

  // Dynamically set document.title for Add / Edit Product
  useEffect(() => {
    const store = settings?.storeName || 'UniqDrop';
    if (initialProduct?.name) {
      document.title = `Edit: ${initialProduct.name} — ${store}`;
    } else {
      document.title = `Add Product — ${store}`;
    }
  }, [initialProduct?.name, settings?.storeName]);

  const displayEmojis = useMemo(() => {
    if (emojiCategory === 'all') {
      return Array.from(new Set(Object.values(EMOJI_COLLECTIONS).flat()));
    }
    return EMOJI_COLLECTIONS[emojiCategory] || [];
  }, [emojiCategory]);

  const displayShortEmojis = useMemo(() => {
    if (shortEmojiCategory === 'all') {
      return Array.from(new Set(Object.values(EMOJI_COLLECTIONS).flat()));
    }
    return EMOJI_COLLECTIONS[shortEmojiCategory] || [];
  }, [shortEmojiCategory]);

  // References
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const variantFileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  // Initialize editor content
  useEffect(() => {
    if (editorRef.current) {
      try {
        document.execCommand('defaultParagraphSeparator', false, 'p');
      } catch {}
      const current = sanitizeProductRichHtml(form.fullDescription || '');
      if (editorRef.current.innerHTML !== current) {
        editorRef.current.innerHTML = current;
      }
    }
    if (shortEditorRef.current) {
      try {
        document.execCommand('defaultParagraphSeparator', false, 'p');
      } catch {}
      const currentShort = sanitizeProductRichHtml(form.shortDescription || '');
      if (shortEditorRef.current.innerHTML !== currentShort) {
        shortEditorRef.current.innerHTML = currentShort;
      }
    }
  }, [initialProduct?.id]);

  // Re-synchronize form fields if initialProduct prop updates to a different product
  useEffect(() => {
    if (initialProduct && initialProduct.id) {
      if (lastLoadedIdRef.current === initialProduct.id) {
        return; // Don't wipe active form inputs for the same product on background sync
      }
      lastLoadedIdRef.current = initialProduct.id;
      isSkuManuallyEditedRef.current = true;
      hasUserEditedOrderRef.current = true;
      const hasFreeDel = Boolean(
        initialProduct.isFreeDelivery ||
        initialProduct.isFreeShipping ||
        (Array.isArray(initialProduct.tags) && initialProduct.tags.includes('free-delivery'))
      );
      setForm({
        ...initialProduct,
        brand: initialProduct.brand || '',
        displayOrder:
          initialProduct.displayOrder !== undefined && initialProduct.displayOrder !== null
            ? Math.max(1, Number(initialProduct.displayOrder))
            : 1,
        shortDescription: initialProduct.shortDescription || '',
        images: initialProduct.images || [],
        productStatus: initialProduct.productStatus || 'active',
        isFreeDelivery: hasFreeDel,
        isFreeShipping: hasFreeDel,
      });
      if (initialProduct.features && Array.isArray(initialProduct.features)) {
        setFeaturesInput(initialProduct.features.join('\n'));
      }
      if (initialProduct.tags && Array.isArray(initialProduct.tags)) {
        setTagsInput(initialProduct.tags.join(', '));
      }
      if (initialProduct.colors && Array.isArray(initialProduct.colors)) {
        setColorsInput(initialProduct.colors.join(', '));
      }
      if (initialProduct.sizes && Array.isArray(initialProduct.sizes)) {
        setSizesInput(initialProduct.sizes.join(', '));
      }
      if (initialProduct.variants && Array.isArray(initialProduct.variants)) {
        setVariants(initialProduct.variants);
      }
      if (initialProduct.slug) {
        setCustomSlug(initialProduct.slug);
      }
      if (initialProduct.specifications) {
        let pairs: { id: string; key: string; value: string }[] = [];
        if (Array.isArray(initialProduct.specifications)) {
          pairs = (initialProduct.specifications as any[]).map((s, idx) => ({
            id: `spec-${idx}-${Date.now()}`,
            key: String(s.key || s.name || `Specification ${idx + 1}`),
            value: String(s.value || s.val || s || ''),
          }));
        } else if (typeof initialProduct.specifications === 'object') {
          pairs = Object.entries(initialProduct.specifications).map(([k, v], idx) => ({
            id: `spec-${idx}-${Date.now()}`,
            key: k,
            value: String(v),
          }));
        }
        setSpecPairs(pairs);
      }
      if (initialProduct.seoTitle !== undefined) {
        setSeoTitle(initialProduct.seoTitle || '');
      }
      if (initialProduct.seoDescription !== undefined) {
        setSeoDescription(initialProduct.seoDescription || '');
      }
      if (initialProduct.seoKeywords && Array.isArray(initialProduct.seoKeywords)) {
        setSeoKeywordsInput(initialProduct.seoKeywords.join(', '));
      }
      if (editorRef.current && initialProduct.fullDescription !== undefined) {
        editorRef.current.innerHTML = sanitizeProductRichHtml(initialProduct.fullDescription);
      }
      if (shortEditorRef.current && initialProduct.shortDescription !== undefined) {
        shortEditorRef.current.innerHTML = sanitizeProductRichHtml(initialProduct.shortDescription);
      }
    }
  }, [initialProduct?.id]);

  useEffect(() => {
    if (!isShortCodeView && shortEditorRef.current) {
      const sanitizedShort = sanitizeProductRichHtml(form.shortDescription || '');
      if (shortEditorRef.current.innerHTML !== sanitizedShort) {
        shortEditorRef.current.innerHTML = sanitizedShort;
      }
    }
  }, [isShortCodeView]);

  const sanitizeSlugInput = (val: string) =>
    val
      .toLowerCase()
      .replace(/[^a-z0-9-\s]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-{2,}/g, '-');

  // Keep slug in sync with name unless user manually modified it
  useEffect(() => {
    if (!isSlugLocked && form.name) {
      setCustomSlug(slugify(form.name));
    }
  }, [form.name, isSlugLocked]);

  // If creating a new product directly via URL before products finish loading, sync default displayOrder & SKU once products arrive
  useEffect(() => {
    if (isEditMode || products.length === 0) return;
    setForm((prev) => {
      const next = { ...prev };
      let changed = false;
      if (!hasUserEditedOrderRef.current) {
        const expectedOrder = products.filter((p) => !p.isDeleted).length + 1;
        if (prev.displayOrder !== expectedOrder) {
          next.displayOrder = expectedOrder;
          changed = true;
        }
      }
      if (!isSkuManuallyEditedRef.current) {
        const nextSku = generateSKUCode(prev.category || '', prev.name || '', products);
        if (prev.sku !== nextSku) {
          next.sku = nextSku;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [isEditMode, products]);

  // Selected category subcategories
  const currentCategory = useMemo(() => {
    return categories.find((c) => c.name === form.category);
  }, [categories, form.category]);

  const subcategoriesList = useMemo(() => {
    return currentCategory?.subcategories || [];
  }, [currentCategory]);

  // Calculate discount percentage dynamically
  const calculatedDiscount = useMemo(() => {
    const reg = Number(form.regularPrice) || 0;
    const sale = Number(form.salePrice) || 0;
    if (reg > sale && reg > 0) {
      return calculateDiscountPercentage(reg, sale);
    }
    return 0;
  }, [form.regularPrice, form.salePrice]);

  // Rich Text Editor Selection & Insertion Helpers
  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    if (!savedRangeRef.current) return;
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const insertHtmlAtCaret = (html: string) => {
    if (editorRef.current) {
      editorRef.current.focus();
    }
    restoreSelection();

    let inserted = false;
    try {
      inserted = document.execCommand('insertHTML', false, html);
    } catch {}

    if (!inserted) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        const frag = document.createDocumentFragment();
        let childNode: ChildNode | null;
        let lastNode: ChildNode | null = null;
        while ((childNode = wrapper.firstChild)) {
          lastNode = frag.appendChild(childNode);
        }
        range.insertNode(frag);
        if (lastNode) {
          range.setStartAfter(lastNode);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } else if (editorRef.current) {
        editorRef.current.innerHTML += html;
      }
    }

    if (editorRef.current) {
      const updated = editorRef.current.innerHTML;
      setForm((prev) => ({ ...prev, fullDescription: updated }));
    }
  };

  const handleExecCommand = (command: string, value: string = '') => {
    if (editorRef.current) {
      editorRef.current.focus();
    }
    document.execCommand(command, false, value);
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      setForm((prev) => ({ ...prev, fullDescription: html }));
    }
  };

  type HeadingTag = 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'blockquote' | 'pre';

  const handleSetHeading = (tag: HeadingTag) => {
    if (editorRef.current) {
      editorRef.current.focus();
    }
    restoreSelection();
    document.execCommand('formatBlock', false, `<${tag}>`);
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      setForm((prev) => ({ ...prev, fullDescription: html }));
    }
    setActiveEditorMenu(null);
  };

  const handleClearFormatting = () => {
    if (editorRef.current) {
      editorRef.current.focus();
    }
    document.execCommand('removeFormat', false, '');
    document.execCommand('formatBlock', false, '<p>');
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      setForm((prev) => ({ ...prev, fullDescription: html }));
    }
    showToast('Formatting reset to normal clean text', 'info');
  };

  const handleApplyTextColor = (color: string, shouldClose: boolean = false) => {
    if (editorRef.current && shouldClose) {
      editorRef.current.focus();
    }
    restoreSelection();
    handleExecCommand('foreColor', color);
    saveSelection();
    if (shouldClose) {
      setActiveEditorMenu(null);
    }
  };

  const handleApplyHighlightColor = (color: string, shouldClose: boolean = false) => {
    if (editorRef.current && shouldClose) {
      editorRef.current.focus();
    }
    restoreSelection();
    if (color === 'transparent') {
      try {
        document.execCommand('removeFormat', false, '');
      } catch {}
    } else {
      try {
        document.execCommand('hiliteColor', false, color);
      } catch {
        document.execCommand('backColor', false, color);
      }
    }
    if (editorRef.current) {
      setForm((prev) => ({ ...prev, fullDescription: editorRef.current?.innerHTML }));
    }
    saveSelection();
    if (shouldClose) {
      setActiveEditorMenu(null);
    }
  };

  const handleSetAlignment = (align: 'left' | 'center' | 'right' | 'justify') => {
    setEditorAlign(align);
    if (align === 'left') handleExecCommand('justifyLeft');
    else if (align === 'center') handleExecCommand('justifyCenter');
    else if (align === 'right') handleExecCommand('justifyRight');
    else if (align === 'justify') handleExecCommand('justifyFull');
    setActiveEditorMenu(null);
  };

  const handleInsertTable = (rows: number, cols: number, isSpecTable: boolean = false) => {
    if (rows <= 0 || cols <= 0) return;

    if (isSpecTable) {
      const specHtml = `
<table class="w-full my-3 border-collapse border border-slate-300 text-sm" style="table-layout: fixed; width: 100%;">
  <thead>
    <tr class="bg-slate-100">
      <th style="width: 35%;" class="border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800">Specification</th>
      <th style="width: 65%;" class="border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800">Details</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td class="border border-slate-300 px-3 py-2 font-medium text-slate-700">Brand / Origin</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">UniqDrop Authentic</td>
    </tr>
    <tr>
      <td class="border border-slate-300 px-3 py-2 font-medium text-slate-700">Material & Build</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">High-Grade Durable Finish</td>
    </tr>
    <tr>
      <td class="border border-slate-300 px-3 py-2 font-medium text-slate-700">Warranty</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">Official 7-Day Replacement Guarantee</td>
    </tr>
  </tbody>
</table>
<p><br></p>`;
      insertHtmlAtCaret(specHtml);
      setActiveEditorMenu(null);
      setTimeout(checkActiveTable, 50);
      return;
    }

    const colWidth = (100 / cols).toFixed(2);
    const minWidthStyle = cols > 6 ? `min-width: ${cols * 85}px;` : '';
    let tableHtml = `<table class="w-full my-3 border-collapse border border-slate-300 text-sm" style="table-layout: fixed; width: 100%; ${minWidthStyle}"><thead><tr class="bg-slate-100">`;
    for (let c = 1; c <= cols; c++) {
      tableHtml += `<th style="width: ${colWidth}%;" class="border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800">Header ${c}</th>`;
    }
    tableHtml += `</tr></thead><tbody>`;
    const dataRows = Math.max(1, rows - 1);
    for (let r = 1; r <= dataRows; r++) {
      tableHtml += `<tr>`;
      for (let c = 1; c <= cols; c++) {
        tableHtml += `<td class="border border-slate-300 px-3 py-2 text-slate-600">&nbsp;</td>`;
      }
      tableHtml += `</tr>`;
    }
    tableHtml += `</tbody></table><p><br></p>`;
    insertHtmlAtCaret(tableHtml);
    setActiveEditorMenu(null);
    setTimeout(checkActiveTable, 50);
  };

  const handleInsertSizeChart = () => {
    const sizeChartHtml = `
<table class="w-full my-3 border-collapse border border-slate-300 text-sm" style="table-layout: fixed; width: 100%; min-width: 520px;">
  <thead>
    <tr class="bg-slate-100">
      <th style="width: 16.66%;" class="border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800">Size</th>
      <th style="width: 16.66%;" class="border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800">Chest</th>
      <th style="width: 16.66%;" class="border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800">Waist</th>
      <th style="width: 16.66%;" class="border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800">Hip</th>
      <th style="width: 16.66%;" class="border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800">Length</th>
      <th style="width: 16.7%;" class="border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800">Shoulder</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td class="border border-slate-300 px-3 py-2 font-semibold text-slate-800">S</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">36" - 38"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">30" - 32"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">36" - 38"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">27"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">17.5"</td>
    </tr>
    <tr>
      <td class="border border-slate-300 px-3 py-2 font-semibold text-slate-800">M</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">38" - 40"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">32" - 34"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">38" - 40"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">28"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">18.5"</td>
    </tr>
    <tr>
      <td class="border border-slate-300 px-3 py-2 font-semibold text-slate-800">L</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">40" - 42"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">34" - 36"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">40" - 42"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">29"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">19.5"</td>
    </tr>
    <tr>
      <td class="border border-slate-300 px-3 py-2 font-semibold text-slate-800">XL</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">42" - 44"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">36" - 38"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">42" - 44"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">30"</td>
      <td class="border border-slate-300 px-3 py-2 text-slate-600">20.5"</td>
    </tr>
  </tbody>
</table>
<p><br></p>`;
    insertHtmlAtCaret(sizeChartHtml);
    setActiveEditorMenu(null);
  };

  const syncEditor = useCallback(() => {
    if (editorRef.current) {
      setForm((prev) => ({ ...prev, fullDescription: editorRef.current?.innerHTML }));
    }
  }, []);

  const checkActiveTable = useCallback(() => {
    if (!editorRef.current) {
      if (activeTableRef.current) setActiveTableInfo(null);
      return;
    }

    const sel = window.getSelection();
    let cell: HTMLTableCellElement | null = null;
    let table: HTMLTableElement | null = null;

    if (sel && sel.rangeCount > 0) {
      const node = sel.anchorNode;
      const el = node instanceof HTMLElement ? node : node?.parentElement;
      if (el && editorRef.current.contains(el)) {
        cell = el.closest('td, th') as HTMLTableCellElement | null;
        table = (cell ? cell.closest('table') : el.closest('table')) as HTMLTableElement | null;
      }
    }

    if (!table || !editorRef.current.contains(table)) {
      if (activeTableRef.current) setActiveTableInfo(null);
      return;
    }

    const row = cell?.closest('tr');
    const allRows = Array.from(table.querySelectorAll('tr'));
    const rowIndex = row ? allRows.indexOf(row) : 0;
    const colIndex = cell && row ? Array.from(row.children).indexOf(cell) : 0;
    const colCount = allRows[0]?.children.length || 0;
    const rowCount = allRows.length;

    const editorBox = editorRef.current.getBoundingClientRect();
    const tBox = table.getBoundingClientRect();

    const colWidthPx = cell
      ? Math.round(cell.getBoundingClientRect().width)
      : allRows[0]?.children[0]
      ? Math.round((allRows[0].children[0] as HTMLElement).getBoundingClientRect().width)
      : 0;
    const rowHeightPx = row
      ? Math.round(row.getBoundingClientRect().height)
      : allRows[0]
      ? Math.round(allRows[0].getBoundingClientRect().height)
      : 0;

    let cellRect: { top: number; left: number; width: number; height: number } | null = null;
    if (cell) {
      const cBox = cell.getBoundingClientRect();
      cellRect = {
        top: cBox.top - editorBox.top,
        left: cBox.left - editorBox.left,
        width: cBox.width,
        height: cBox.height,
      };
    }

    const firstRowCells = allRows[0] ? (Array.from(allRows[0].children) as HTMLElement[]) : [];
    const colBounds = firstRowCells.map((th, idx) => {
      const hBox = th.getBoundingClientRect();
      return {
        idx,
        rightX: hBox.right - editorBox.left,
        width: hBox.width,
      };
    });

    setActiveTableInfo({
      table,
      cell,
      colIndex,
      rowIndex,
      colCount,
      rowCount,
      colWidthPx,
      rowHeightPx,
      tableRect: {
        top: tBox.top - editorBox.top,
        left: tBox.left - editorBox.left,
        width: tBox.width,
        height: tBox.height,
        bottom: tBox.bottom - editorBox.top,
      },
      cellRect,
      colBounds,
    });
  }, []);

  // Listen to selection changes and scroll inside the editor to keep table handles aligned
  useEffect(() => {
    const handleSelection = () => {
      const sel = window.getSelection();
      if (sel && sel.anchorNode && editorRef.current?.contains(sel.anchorNode)) {
        checkActiveTable();
      }
    };
    const handleScroll = () => {
      checkActiveTable();
    };

    const ed = editorRef.current;
    if (ed) {
      ed.addEventListener('scroll', handleScroll, { passive: true });
    }
    document.addEventListener('selectionchange', handleSelection);

    return () => {
      document.removeEventListener('selectionchange', handleSelection);
      if (ed) {
        ed.removeEventListener('scroll', handleScroll);
      }
    };
  }, [checkActiveTable]);

  const handleTableAddColRight = (e?: React.MouseEvent) => {
    e?.preventDefault();
    const sel = window.getSelection();
    let cell: HTMLElement | null = activeTableInfo?.cell || null;
    if (!cell && sel && sel.rangeCount > 0) {
      const node = sel.anchorNode;
      const el = node instanceof HTMLElement ? node : node?.parentElement;
      cell = el?.closest('td, th') as HTMLElement | null;
    }
    const row = cell?.closest('tr');
    const table = activeTableInfo?.table || (row || cell)?.closest('table') || editorRef.current?.querySelector('table');
    if (!table) return;

    const allRows = table.querySelectorAll('tr');
    if (allRows.length === 0) return;

    const colIndex = cell && row ? Array.from(row.children).indexOf(cell) : allRows[0].children.length - 1;
    const newColCount = (allRows[0].children.length || 0) + 1;
    const colWidth = (100 / newColCount).toFixed(2);

    allRows.forEach((r, idx) => {
      const isHeader = r.parentElement?.tagName === 'THEAD' || idx === 0;
      const newCell = document.createElement(isHeader ? 'th' : 'td');
      newCell.className = isHeader
        ? 'border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800 bg-slate-100'
        : 'border border-slate-300 px-3 py-2 text-slate-600';
      newCell.innerHTML = isHeader ? `Header ${newColCount}` : '&nbsp;';
      newCell.style.width = `${colWidth}%`;

      if (colIndex >= 0 && colIndex < r.children.length) {
        r.children[colIndex].after(newCell);
      } else {
        r.appendChild(newCell);
      }
    });

    if (newColCount > 6) {
      table.style.minWidth = `${newColCount * 90}px`;
    }

    syncEditor();
    setTimeout(checkActiveTable, 20);
  };
  const handleTableAddCol = handleTableAddColRight;
  const handleAddTableCol = handleTableAddColRight;

  const handleTableAddColLeft = (e?: React.MouseEvent) => {
    e?.preventDefault();
    const sel = window.getSelection();
    let cell: HTMLElement | null = activeTableInfo?.cell || null;
    if (!cell && sel && sel.rangeCount > 0) {
      const node = sel.anchorNode;
      const el = node instanceof HTMLElement ? node : node?.parentElement;
      cell = el?.closest('td, th') as HTMLElement | null;
    }
    const row = cell?.closest('tr');
    const table = activeTableInfo?.table || (row || cell)?.closest('table') || editorRef.current?.querySelector('table');
    if (!table) return;

    const allRows = table.querySelectorAll('tr');
    if (allRows.length === 0) return;

    const colIndex = cell && row ? Array.from(row.children).indexOf(cell) : 0;
    const newColCount = (allRows[0].children.length || 0) + 1;
    const colWidth = (100 / newColCount).toFixed(2);

    allRows.forEach((r, idx) => {
      const isHeader = r.parentElement?.tagName === 'THEAD' || idx === 0;
      const newCell = document.createElement(isHeader ? 'th' : 'td');
      newCell.className = isHeader
        ? 'border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800 bg-slate-100'
        : 'border border-slate-300 px-3 py-2 text-slate-600';
      newCell.innerHTML = isHeader ? `Header` : '&nbsp;';
      newCell.style.width = `${colWidth}%`;

      if (colIndex >= 0 && colIndex < r.children.length) {
        r.children[colIndex].before(newCell);
      } else if (r.firstChild) {
        r.insertBefore(newCell, r.firstChild);
      } else {
        r.appendChild(newCell);
      }
    });

    if (newColCount > 6) {
      table.style.minWidth = `${newColCount * 90}px`;
    }

    syncEditor();
    setTimeout(checkActiveTable, 20);
  };

  const handleTableDeleteCol = (e?: React.MouseEvent) => {
    e?.preventDefault();
    const sel = window.getSelection();
    let cell: HTMLElement | null = activeTableInfo?.cell || null;
    if (!cell && sel && sel.rangeCount > 0) {
      const node = sel.anchorNode;
      const el = node instanceof HTMLElement ? node : node?.parentElement;
      cell = el?.closest('td, th') as HTMLElement | null;
    }
    const row = cell?.closest('tr');
    const table = activeTableInfo?.table || (row || cell)?.closest('table') || editorRef.current?.querySelector('table');
    if (!table) return;

    const allRows = table.querySelectorAll('tr');
    if (allRows.length === 0) return;
    const currentColCount = allRows[0].children.length;

    if (currentColCount <= 1) {
      handleTableDelete(e);
      return;
    }

    const colIndex = cell && row ? Array.from(row.children).indexOf(cell) : currentColCount - 1;
    if (colIndex < 0) return;

    allRows.forEach((r) => {
      if (colIndex < r.children.length) {
        r.children[colIndex].remove();
      }
    });

    const newColCount = Math.max(1, currentColCount - 1);
    const colWidth = (100 / newColCount).toFixed(2);
    const headers = table.querySelectorAll('th');
    headers.forEach((th) => {
      (th as HTMLElement).style.width = `${colWidth}%`;
    });

    syncEditor();
    setTimeout(checkActiveTable, 20);
  };
  const handleDeleteTableCol = handleTableDeleteCol;

  const handleTableAddRowBelow = (e?: React.MouseEvent) => {
    e?.preventDefault();
    const sel = window.getSelection();
    let cell: HTMLElement | null = activeTableInfo?.cell || null;
    if (!cell && sel && sel.rangeCount > 0) {
      const node = sel.anchorNode;
      const el = node instanceof HTMLElement ? node : node?.parentElement;
      cell = el?.closest('td, th') as HTMLElement | null;
    }
    const row = cell?.closest('tr');
    const table = activeTableInfo?.table || (row || cell)?.closest('table') || editorRef.current?.querySelector('table');
    if (!table) return;

    const allRows = table.querySelectorAll('tr');
    if (allRows.length === 0) return;

    const targetRow = row || table.querySelector('tbody tr:last-child') || allRows[allRows.length - 1];
    if (!targetRow) return;

    const colCount = targetRow.children.length || allRows[0]?.children.length || 3;
    const newRow = document.createElement('tr');
    for (let i = 0; i < colCount; i++) {
      const newCell = document.createElement('td');
      newCell.className = 'border border-slate-300 px-3 py-2 text-slate-600';
      newCell.innerHTML = '&nbsp;';
      newRow.appendChild(newCell);
    }
    targetRow.after(newRow);

    syncEditor();
    setTimeout(checkActiveTable, 20);
  };
  const handleTableAddRow = handleTableAddRowBelow;
  const handleAddTableRow = handleTableAddRowBelow;

  const handleTableAddRowAbove = (e?: React.MouseEvent) => {
    e?.preventDefault();
    const sel = window.getSelection();
    let cell: HTMLElement | null = activeTableInfo?.cell || null;
    if (!cell && sel && sel.rangeCount > 0) {
      const node = sel.anchorNode;
      const el = node instanceof HTMLElement ? node : node?.parentElement;
      cell = el?.closest('td, th') as HTMLElement | null;
    }
    const row = cell?.closest('tr');
    const table = activeTableInfo?.table || (row || cell)?.closest('table') || editorRef.current?.querySelector('table');
    if (!table) return;

    const allRows = table.querySelectorAll('tr');
    if (allRows.length === 0) return;

    const targetRow = row || allRows[0];
    if (!targetRow) return;

    const isHeaderRow = targetRow.parentElement?.tagName === 'THEAD' || (targetRow === allRows[0] && !!targetRow.querySelector('th'));
    const colCount = targetRow.children.length || allRows[0]?.children.length || 3;
    const newRow = document.createElement('tr');
    for (let i = 0; i < colCount; i++) {
      const newCell = document.createElement(isHeaderRow ? 'th' : 'td');
      newCell.className = isHeaderRow
        ? 'border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800 bg-slate-100'
        : 'border border-slate-300 px-3 py-2 text-slate-600';
      newCell.innerHTML = isHeaderRow ? `Header` : '&nbsp;';
      newRow.appendChild(newCell);
    }
    targetRow.before(newRow);

    syncEditor();
    setTimeout(checkActiveTable, 20);
  };

  const handleTableDeleteRow = (e?: React.MouseEvent) => {
    e?.preventDefault();
    const sel = window.getSelection();
    let cell: HTMLElement | null = activeTableInfo?.cell || null;
    if (!cell && sel && sel.rangeCount > 0) {
      const node = sel.anchorNode;
      const el = node instanceof HTMLElement ? node : node?.parentElement;
      cell = el?.closest('td, th') as HTMLElement | null;
    }
    const row = cell?.closest('tr');
    const table = activeTableInfo?.table || (row || cell)?.closest('table') || editorRef.current?.querySelector('table');
    if (!table) return;

    const allRows = table.querySelectorAll('tr');
    if (allRows.length <= 1) {
      handleTableDelete(e);
      return;
    }

    const targetRow = row || table.querySelector('tbody tr:last-child') || allRows[allRows.length - 1];
    if (targetRow) {
      targetRow.remove();
    }

    syncEditor();
    setTimeout(checkActiveTable, 20);
  };
  const handleDeleteTableRow = handleTableDeleteRow;

  const handleTableAdjustColWidth = (deltaPx: number, e?: React.MouseEvent) => {
    e?.preventDefault();
    if (!activeTableInfo) return;
    const { table, colIndex } = activeTableInfo;
    const allRows = table.querySelectorAll('tr');
    if (allRows.length === 0) return;

    const targetCol = colIndex >= 0 ? colIndex : 0;
    const firstRowCell = allRows[0]?.children[targetCol] as HTMLElement | undefined;
    if (!firstRowCell) return;

    const currentWidth = firstRowCell.getBoundingClientRect().width;
    const newWidth = Math.max(50, Math.round(currentWidth + deltaPx));

    allRows.forEach((r) => {
      const c = r.children[targetCol] as HTMLElement | undefined;
      if (c) {
        c.style.width = `${newWidth}px`;
        c.style.minWidth = `${newWidth}px`;
      }
    });

    const currentTableWidth = table.getBoundingClientRect().width;
    if (deltaPx > 0) {
      table.style.minWidth = `${Math.round(currentTableWidth + deltaPx)}px`;
    }

    syncEditor();
    setTimeout(checkActiveTable, 20);
  };

  const handleTableAdjustRowHeight = (deltaPx: number, e?: React.MouseEvent) => {
    e?.preventDefault();
    if (!activeTableInfo) return;
    const { table, rowIndex } = activeTableInfo;
    const allRows = Array.from(table.querySelectorAll('tr'));
    if (allRows.length === 0) return;

    const targetRow = rowIndex >= 0 && rowIndex < allRows.length ? allRows[rowIndex] : allRows[0];
    const currentHeight = targetRow.getBoundingClientRect().height;
    const newHeight = Math.max(34, Math.round(currentHeight + deltaPx));

    targetRow.style.height = `${newHeight}px`;
    Array.from(targetRow.children).forEach((c) => {
      (c as HTMLElement).style.height = `${newHeight}px`;
    });

    syncEditor();
    setTimeout(checkActiveTable, 20);
  };

  const handleTableResetColWidths = (e?: React.MouseEvent) => {
    e?.preventDefault();
    if (!activeTableInfo) return;
    const { table } = activeTableInfo;
    const allRows = table.querySelectorAll('tr');
    if (allRows.length === 0) return;

    const colCount = allRows[0].children.length;
    const pct = (100 / colCount).toFixed(2);

    allRows.forEach((r) => {
      Array.from(r.children).forEach((c) => {
        const el = c as HTMLElement;
        el.style.width = `${pct}%`;
        el.style.minWidth = '';
      });
    });

    table.style.width = '100%';
    table.style.minWidth = colCount > 6 ? `${colCount * 90}px` : '';

    syncEditor();
    setTimeout(checkActiveTable, 20);
  };

  const handleTableDelete = (e?: React.MouseEvent) => {
    e?.preventDefault();
    const sel = window.getSelection();
    let cell: HTMLElement | null = activeTableInfo?.cell || null;
    if (!cell && sel && sel.rangeCount > 0) {
      const node = sel.anchorNode;
      const el = node instanceof HTMLElement ? node : node?.parentElement;
      cell = el?.closest('td, th') as HTMLElement | null;
    }
    const table = activeTableInfo?.table || cell?.closest('table') || editorRef.current?.querySelector('table');
    if (table) {
      table.remove();
      setActiveTableInfo(null);
      syncEditor();
    }
  };
  const handleDeleteTable = handleTableDelete;

  const handleColResizeMouseDown = (
    colIdx: number,
    initialWidth: number,
    e: React.MouseEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activeTableInfo) return;

    const table = activeTableInfo.table;
    const startX = e.clientX;
    const allRows = table.querySelectorAll('tr');

    const onMouseMove = (moveEvent: MouseEvent) => {
      moveEvent.preventDefault();
      const delta = moveEvent.clientX - startX;
      const newWidth = Math.max(50, Math.round(initialWidth + delta));
      allRows.forEach((r) => {
        const cell = r.children[colIdx] as HTMLElement | undefined;
        if (cell) {
          cell.style.width = `${newWidth}px`;
          cell.style.minWidth = `${newWidth}px`;
        }
      });
      checkActiveTable();
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      syncEditor();
      checkActiveTable();
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleInsertLinkModal = () => {
    if (!linkModalUrl.trim()) return;
    let url = linkModalUrl.trim();
    if (!/^(https?:|mailto:|tel:)/i.test(url) && !url.startsWith('/')) {
      url = `https://${url}`;
    }
    if (!isSafeCatalogLinkUrl(url)) {
      showToast('Invalid link URL. Only http(s), mailto, tel, or relative paths are allowed.', 'error');
      return;
    }

    const displayText = escapeHtmlText(linkModalText.trim() || url);
    const safeHref = escapeHtmlText(url);
    const targetAttr = linkOpenNewTab ? ' target="_blank" rel="noopener noreferrer"' : '';
    const linkHtml = `<a href="${safeHref}"${targetAttr} class="text-blue-600 underline font-semibold hover:text-blue-800">${displayText}</a>&nbsp;`;

    insertHtmlAtCaret(linkHtml);
    setLinkModalUrl('');
    setLinkModalText('');
    setActiveEditorMenu(null);
  };

  const handleRemoveLink = () => {
    handleExecCommand('unlink');
    setActiveEditorMenu(null);
  };

  const handleInsertImageUrl = () => {
    const rawUrl = editorImageUrlInput.trim();
    if (!rawUrl) return;
    if (!isSafeCatalogAssetUrl(rawUrl)) {
      showToast('Invalid image URL. Please enter a valid http(s) or relative image URL.', 'error');
      return;
    }
    const safeSrc = escapeHtmlText(rawUrl);
    const imgHtml = `<p style="text-align: center;"><img src="${safeSrc}" alt="Product Image" class="rounded-xl max-w-full my-3 inline-block border border-slate-200" /></p><p><br></p>`;
    insertHtmlAtCaret(imgHtml);
    setEditorImageUrlInput('');
    setActiveEditorMenu(null);
    showToast('Image inserted!', 'success');
  };

  const handleEditorImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingEditorImage(true);
    try {
      const url = await uploadImageToCdn(file, 'uniqdrop_products', undefined, { strictCdn: true });
      if (!isSafeCatalogAssetUrl(url)) {
        throw new Error('Uploaded image URL is invalid.');
      }
      const safeSrc = escapeHtmlText(url);
      const imgHtml = `<p style="text-align: center;"><img src="${safeSrc}" alt="Product Image" class="rounded-xl max-w-full my-3 inline-block border border-slate-200" /></p><p><br></p>`;
      insertHtmlAtCaret(imgHtml);
      setActiveEditorMenu(null);
      showToast('Image uploaded and inserted!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to upload image to Cloud CDN', 'error');
    } finally {
      setIsUploadingEditorImage(false);
      if (editorImageFileInputRef.current) {
        editorImageFileInputRef.current.value = '';
      }
    }
  };

  const handleInsertVideoUrl = () => {
    if (!editorVideoUrlInput.trim()) return;
    const url = editorVideoUrlInput.trim();
    if (!isSafeCatalogAssetUrl(url)) {
      showToast('Invalid video URL. Please enter a valid YouTube, Vimeo, or http(s) video URL.', 'error');
      return;
    }

    // YouTube check
    const ytMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|shorts\/)|&v=)([\w-]{11})/);
    if (ytMatch && ytMatch[1]) {
      const videoId = ytMatch[1];
      const ytHtml = `
<div style="position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; max-width: 100%; margin: 14px 0; border-radius: 12px;">
  <iframe src="https://www.youtube-nocookie.com/embed/${videoId}" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0; border-radius: 12px;" allowfullscreen></iframe>
</div><p><br></p>`;
      insertHtmlAtCaret(ytHtml);
      setEditorVideoUrlInput('');
      setActiveEditorMenu(null);
      showToast('YouTube video embedded!', 'success');
      return;
    }

    // Vimeo check
    const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
    if (vimeoMatch && vimeoMatch[1]) {
      const vimeoId = vimeoMatch[1];
      const vimeoHtml = `
<div style="position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; max-width: 100%; margin: 14px 0; border-radius: 12px;">
  <iframe src="https://player.vimeo.com/video/${vimeoId}" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0; border-radius: 12px;" allowfullscreen></iframe>
</div><p><br></p>`;
      insertHtmlAtCaret(vimeoHtml);
      setEditorVideoUrlInput('');
      setActiveEditorMenu(null);
      showToast('Vimeo video embedded!', 'success');
      return;
    }

    // Direct MP4 or other video
    const safeSrc = escapeHtmlText(url);
    const videoHtml = `
<div style="max-width: 100%; margin: 14px 0;">
  <video src="${safeSrc}" controls style="max-width: 100%; border-radius: 12px; border: 1px solid #e2e8f0;"></video>
</div><p><br></p>`;
    insertHtmlAtCaret(videoHtml);
    setEditorVideoUrlInput('');
    setActiveEditorMenu(null);
    showToast('Video player inserted!', 'success');
  };

  const handleInsertTemplate = (type: 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'quote' | 'callout' | 'divider' | 'features' | 'specs' | 'warranty') => {
    if (type === 'h1' || type === 'h2' || type === 'h3' || type === 'h4' || type === 'p') {
      handleSetHeading(type);
    } else if (type === 'quote') {
      handleExecCommand('formatBlock', '<blockquote>');
    } else if (type === 'divider') {
      insertHtmlAtCaret('<hr><p></p>');
    } else if (type === 'callout') {
      insertHtmlAtCaret(`
<div style="background-color: #eff6ff; border-left: 4px solid #3b82f6; padding: 12px 16px; margin: 12px 0; border-radius: 6px;">
  <strong style="color: #1e40af;">💡 Special Highlight:</strong> Enter key takeaway or special feature note here.
</div><p><br></p>`);
    } else if (type === 'features') {
      insertHtmlAtCaret(`
<h3>✨ Key Features & Highlights</h3>
<ul>
  <li><strong>Premium Durability:</strong> Engineered with superior materials for outstanding everyday durability.</li>
  <li><strong>Ergonomic & Modern Design:</strong> Crafted for effortless handling and a sleek modern aesthetic.</li>
  <li><strong>High Performance:</strong> Delivers exceptional and consistent results with zero hassle.</li>
  <li><strong>100% Satisfaction Guarantee:</strong> Fully backed by UniqDrop verified customer support.</li>
</ul><p><br></p>`);
    } else if (type === 'specs') {
      handleInsertTable(3, 2, true);
      return;
    } else if (type === 'warranty') {
      insertHtmlAtCaret(`
<div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; padding: 14px 18px; border-radius: 8px; margin: 14px 0;">
  <h4 style="color: #166534; margin: 0 0 6px 0; font-weight: 600;">🛡️ 100% Authentic & Replacement Guarantee</h4>
  <p style="color: #15803d; margin: 0; font-size: 13px;">Fast nationwide shipping with full inspection before cash on delivery payment.</p>
</div><p><br></p>`);
    }
    setActiveEditorMenu(null);
  };

  const handleInsertEmoji = (emoji: string) => {
    if (editorRef.current) {
      editorRef.current.focus();
    }
    restoreSelection();
    const success = document.execCommand('insertText', false, emoji);
    if (!success && editorRef.current) {
      editorRef.current.innerHTML += emoji;
    }
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      setForm((prev) => ({ ...prev, fullDescription: html }));
    }
  };

  const toggleCodeView = () => {
    if (!isCodeView) {
      if (editorRef.current) {
        setForm((prev) => ({ ...prev, fullDescription: editorRef.current?.innerHTML }));
      }
      setIsCodeView(true);
    } else {
      setIsCodeView(false);
    }
  };

  useEffect(() => {
    if (!isCodeView && editorRef.current) {
      const sanitizedFull = sanitizeProductRichHtml(form.fullDescription || '');
      if (editorRef.current.innerHTML !== sanitizedFull) {
        editorRef.current.innerHTML = sanitizedFull;
      }
    }
  }, [isCodeView]);

  // Ensure visual editor content stays safely synchronized when returning to edit mode
  useEffect(() => {
    if (descTab === 'edit' && !isCodeView && editorRef.current) {
      const cur = editorRef.current.innerHTML;
      if ((!cur || cur === '<p><br></p>' || cur === '<br>') && form.fullDescription) {
        editorRef.current.innerHTML = sanitizeProductRichHtml(form.fullDescription);
      }
    }
  }, [descTab, isCodeView]);

  // Short Description Rich Editor Helpers
  const saveShortSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      shortSavedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreShortSelection = () => {
    if (!shortSavedRangeRef.current) return;
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(shortSavedRangeRef.current);
    }
  };

  const insertHtmlAtShortCaret = (html: string) => {
    if (shortEditorRef.current) {
      shortEditorRef.current.focus();
    }
    restoreShortSelection();

    let inserted = false;
    try {
      inserted = document.execCommand('insertHTML', false, html);
    } catch {}

    if (!inserted) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        const frag = document.createDocumentFragment();
        let childNode: ChildNode | null;
        let lastNode: ChildNode | null = null;
        while ((childNode = wrapper.firstChild)) {
          lastNode = frag.appendChild(childNode);
        }
        range.insertNode(frag);
        if (lastNode) {
          range.setStartAfter(lastNode);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } else if (shortEditorRef.current) {
        shortEditorRef.current.innerHTML += html;
      }
    }

    if (shortEditorRef.current) {
      const updated = shortEditorRef.current.innerHTML;
      setForm((prev) => ({ ...prev, shortDescription: updated }));
    }
  };

  const handleShortExecCommand = (command: string, value: string = '') => {
    if (shortEditorRef.current) {
      shortEditorRef.current.focus();
    }
    document.execCommand(command, false, value);
    if (shortEditorRef.current) {
      const html = shortEditorRef.current.innerHTML;
      setForm((prev) => ({ ...prev, shortDescription: html }));
    }
  };

  const handleShortClearFormatting = () => {
    if (shortEditorRef.current) {
      shortEditorRef.current.focus();
    }
    document.execCommand('removeFormat', false, '');
    document.execCommand('formatBlock', false, '<p>');
    if (shortEditorRef.current) {
      const html = shortEditorRef.current.innerHTML;
      setForm((prev) => ({ ...prev, shortDescription: html }));
    }
    showToast('Short description formatting reset', 'info');
  };

  const handleShortApplyTextColor = (color: string, shouldClose: boolean = false) => {
    if (shortEditorRef.current && shouldClose) {
      shortEditorRef.current.focus();
    }
    restoreShortSelection();
    handleShortExecCommand('foreColor', color);
    saveShortSelection();
    if (shouldClose) {
      setActiveShortMenu(null);
    }
  };

  const handleShortApplyHighlightColor = (color: string, shouldClose: boolean = false) => {
    if (shortEditorRef.current && shouldClose) {
      shortEditorRef.current.focus();
    }
    restoreShortSelection();
    if (color === 'transparent') {
      try {
        document.execCommand('removeFormat', false, '');
      } catch {}
    } else {
      try {
        document.execCommand('hiliteColor', false, color);
      } catch {
        document.execCommand('backColor', false, color);
      }
    }
    if (shortEditorRef.current) {
      setForm((prev) => ({ ...prev, shortDescription: shortEditorRef.current?.innerHTML }));
    }
    saveShortSelection();
    if (shouldClose) {
      setActiveShortMenu(null);
    }
  };

  const handleShortSetAlignment = (align: 'left' | 'center' | 'right' | 'justify') => {
    setShortAlign(align);
    if (align === 'left') handleShortExecCommand('justifyLeft');
    else if (align === 'center') handleShortExecCommand('justifyCenter');
    else if (align === 'right') handleShortExecCommand('justifyRight');
    else if (align === 'justify') handleShortExecCommand('justifyFull');
    setActiveShortMenu(null);
  };

  const handleShortInsertLinkModal = () => {
    if (!shortLinkModalUrl.trim()) return;
    let url = shortLinkModalUrl.trim();
    if (!/^(https?:|mailto:|tel:)/i.test(url) && !url.startsWith('/')) {
      url = `https://${url}`;
    }
    if (!isSafeCatalogLinkUrl(url)) {
      showToast('Invalid link URL. Only http(s), mailto, tel, or relative paths are allowed.', 'error');
      return;
    }

    const displayText = escapeHtmlText(shortLinkModalText.trim() || url);
    const safeHref = escapeHtmlText(url);
    const targetAttr = shortLinkOpenNewTab ? ' target="_blank" rel="noopener noreferrer"' : '';
    const linkHtml = `<a href="${safeHref}"${targetAttr} class="text-blue-600 underline font-semibold hover:text-blue-800">${displayText}</a>&nbsp;`;

    insertHtmlAtShortCaret(linkHtml);
    setShortLinkModalUrl('');
    setShortLinkModalText('');
    setActiveShortMenu(null);
  };

  const handleShortRemoveLink = () => {
    handleShortExecCommand('unlink');
    setActiveShortMenu(null);
  };

  const handleShortInsertEmoji = (emoji: string) => {
    if (shortEditorRef.current) {
      shortEditorRef.current.focus();
    }
    restoreShortSelection();
    const success = document.execCommand('insertText', false, emoji);
    if (!success && shortEditorRef.current) {
      shortEditorRef.current.innerHTML += emoji;
    }
    if (shortEditorRef.current) {
      const html = shortEditorRef.current.innerHTML;
      setForm((prev) => ({ ...prev, shortDescription: html }));
    }
  };

  const handleInsertHorizontalRule = () => {
    insertHtmlAtCaret('<hr><p></p>');
  };

  const toggleShortCodeView = () => {
    if (!isShortCodeView) {
      if (shortEditorRef.current) {
        setForm((prev) => ({ ...prev, shortDescription: shortEditorRef.current?.innerHTML }));
      }
      setIsShortCodeView(true);
    } else {
      setIsShortCodeView(false);
    }
  };

  // Image Upload Handlers
  const processMultipleImageFiles = async (fileList: File[]) => {
    const validImages = fileList.filter((f) => f && f.type.startsWith('image/'));
    if (validImages.length === 0) {
      showToast('Please select valid image files (PNG, JPG, WebP)', 'warning');
      return;
    }

    // Create instant local blob previews so the user immediately sees the uploading images
    const previewItems = validImages.map((file, idx) => ({
      id: `pending-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
      url: URL.createObjectURL(file),
      name: file.name,
    }));

    setPendingUploads(previewItems);
    setIsUploadingMedia(true);
    setUploadProgressPercent(10);
    setUploadProgressText(`Uploading 0 of ${validImages.length} images...`);

    try {
      const uploadedUrls = (
        await uploadMultipleImagesToCdn(
          validImages,
          'uniqdrop_products',
          (completed, total) => {
            const pct = Math.min(95, Math.round((completed / total) * 100));
            setUploadProgressPercent(pct);
            setUploadProgressText(`Uploading ${completed} of ${total} images to Cloud CDN (${pct}%)...`);
          },
          { strictCdn: true }
        )
      ).filter(Boolean);

      setUploadProgressPercent(100);
      setUploadProgressText('Optimizing & finishing up...');

      // Brief smooth transition
      await new Promise((r) => setTimeout(r, 250));

      if (uploadedUrls.length > 0) {
        setForm((prev) => ({
          ...prev,
          images: [...(prev.images || []), ...uploadedUrls],
        }));
        showToast(`Successfully uploaded ${uploadedUrls.length} image(s)!`, 'success');
      } else {
        showToast('Failed to upload selected image(s)', 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Error uploading images to Cloud CDN', 'error');
    } finally {
      // Clean up local blob object URLs to free memory
      previewItems.forEach((item) => {
        try {
          URL.revokeObjectURL(item.url);
        } catch {}
      });
      setPendingUploads([]);
      setIsUploadingMedia(false);
      setUploadProgressPercent(0);
      setUploadProgressText('');
      if (imageFileInputRef.current) imageFileInputRef.current.value = '';
    }
  };

  const handleMultipleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await processMultipleImageFiles(Array.from(files));
  };

  const handleImageDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingImages(false);
    if (isUploadingMedia) return;
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      await processMultipleImageFiles(Array.from(files));
    }
  };

  const handleAddImageUrl = () => {
    const raw = imageUrlInput.trim();
    if (!raw) return;
    if (!isSafeCatalogAssetUrl(raw)) {
      showToast('Invalid image URL. Only http(s) or relative paths are allowed.', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      images: [...(prev.images || []), raw],
    }));
    setImageUrlInput('');
    showToast('Image URL added!', 'info');
  };

  const handleRemoveImage = (index: number) => {
    setForm((prev) => ({
      ...prev,
      images: (prev.images || []).filter((_, i) => i !== index),
    }));
  };

  const handleSetMainImage = (index: number) => {
    if (!form.images) return;
    const list = [...form.images];
    const [selected] = list.splice(index, 1);
    list.unshift(selected);
    setForm((prev) => ({ ...prev, images: list }));
    showToast('Set as main cover image!', 'info');
  };

  // Video Upload Handlers
  const handleVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      showToast('Video file size should be less than 50MB', 'error');
      return;
    }

    setIsUploadingMedia(true);
    setIsUploadingVideo(true);
    setUploadProgressPercent(10);
    setUploadProgressText(`Preparing video "${file.name}" (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`);

    try {
      const videoResultUrl = await uploadVideoToCdn(file, 'uniqdrop_videos', (pct, stage) => {
        setUploadProgressPercent(pct);
        if (stage) setUploadProgressText(stage);
      });
      if (!videoResultUrl) {
        showToast('Failed to read video file', 'error');
        return;
      }
      setForm((prev) => ({ ...prev, videoUrl: videoResultUrl }));
      showToast(
        videoResultUrl.startsWith('http') ? 'Video uploaded to Cloud CDN!' : 'Video attached!',
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to upload video file', 'error');
    } finally {
      setIsUploadingMedia(false);
      setIsUploadingVideo(false);
      setUploadProgressPercent(0);
      setUploadProgressText('');
      if (videoFileInputRef.current) videoFileInputRef.current.value = '';
    }
  };

  const handleAddVideoUrl = () => {
    const raw = videoUrlInput.trim();
    if (!raw) return;
    if (!isSafeCatalogAssetUrl(raw)) {
      showToast('Invalid video URL. Only http(s) or relative paths are allowed.', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      videoUrl: raw,
    }));
    setVideoUrlInput('');
    showToast('Video URL updated!', 'info');
  };

  // Variant Helpers
  const getNextVariantSku = (baseSku: string, existingVariants: ProductVariant[]): string => {
    const usedSkus = new Set(existingVariants.map((v) => (v.sku || '').toUpperCase().trim()).filter(Boolean));
    let idx = existingVariants.length + 1;
    let candidate = `${baseSku}-V${idx}`;
    while (usedSkus.has(candidate.toUpperCase())) {
      idx++;
      candidate = `${baseSku}-V${idx}`;
    }
    return candidate;
  };

  const handleAddVariant = () => {
    const newVarId = `var-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    const baseSku = form.sku || generateSKUCode(form.category, form.name, products);
    const varSku = getNextVariantSku(baseSku, variants);
    const defaultImg = form.images && form.images.length > 0 ? form.images[0] : '';
    setVariants((prev) => [
      ...prev,
      {
        id: newVarId,
        name: '',
        image: defaultImg,
        price: form.salePrice ? Number(form.salePrice) : undefined,
        regularPrice: form.regularPrice ? Number(form.regularPrice) : undefined,
        sku: varSku,
        stockQuantity: form.stockQuantity ? Number(form.stockQuantity) : undefined,
      },
    ]);
  };

  const handleRemoveVariant = (id: string) => {
    setVariants((prev) => prev.filter((v) => v.id !== id));
  };

  const handleUpdateVariant = (id: string, field: keyof ProductVariant, value: any) => {
    setVariants((prev) =>
      prev.map((v) => (v.id === id ? { ...v, [field]: value } : v))
    );
  };

  const handleDuplicateVariant = (v: ProductVariant) => {
    const newVarId = `var-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    const baseSku = form.sku || generateSKUCode(form.category, form.name, products);
    const varSku = getNextVariantSku(baseSku, variants);
    setVariants((prev) => [
      ...prev,
      {
        ...v,
        id: newVarId,
        name: `${v.name} (Copy)`,
        sku: varSku,
      },
    ]);
    showToast('Variant duplicated', 'info');
  };

  const runAutoGenerateVariants = () => {
    const colors = colorsInput
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const sizes = sizesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (colors.length === 0 && sizes.length === 0) {
      showToast('Please enter some colors or sizes first to generate variants!', 'warning');
      return;
    }

    const baseSku = form.sku || generateSKUCode(form.category, form.name, products);
    const generated: ProductVariant[] = [];

    if (colors.length > 0 && sizes.length > 0) {
      let count = 1;
      colors.forEach((c, cIdx) => {
        sizes.forEach((s) => {
          const img =
            (form.images && form.images[cIdx % form.images.length]) ||
            (form.images && form.images[0]) ||
            '';
          generated.push({
            id: `var-${Date.now()}-${count}`,
            name: `${c} / ${s}`,
            color: c,
            size: s,
            image: img,
            price: form.salePrice ? Number(form.salePrice) : undefined,
            regularPrice: form.regularPrice ? Number(form.regularPrice) : undefined,
            sku: `${baseSku}-${c.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase()}-${s.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}`,
            stockQuantity:
              form.stockQuantity !== undefined && !isNaN(Number(form.stockQuantity))
                ? Number(form.stockQuantity)
                : undefined,
          });
          count++;
        });
      });
    } else if (colors.length > 0) {
      colors.forEach((c, cIdx) => {
        const img =
          (form.images && form.images[cIdx % form.images.length]) ||
          (form.images && form.images[0]) ||
          '';
        generated.push({
          id: `var-${Date.now()}-${cIdx + 1}`,
          name: c,
          color: c,
          image: img,
          price: form.salePrice ? Number(form.salePrice) : undefined,
          regularPrice: form.regularPrice ? Number(form.regularPrice) : undefined,
          sku: `${baseSku}-${c.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()}`,
          stockQuantity:
            form.stockQuantity !== undefined && !isNaN(Number(form.stockQuantity))
              ? Number(form.stockQuantity)
              : undefined,
        });
      });
    } else if (sizes.length > 0) {
      sizes.forEach((s, sIdx) => {
        const img = (form.images && form.images[0]) || '';
        generated.push({
          id: `var-${Date.now()}-${sIdx + 1}`,
          name: `Size ${s}`,
          size: s,
          image: img,
          price: form.salePrice ? Number(form.salePrice) : undefined,
          regularPrice: form.regularPrice ? Number(form.regularPrice) : undefined,
          sku: `${baseSku}-${s.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}`,
          stockQuantity:
            form.stockQuantity !== undefined && !isNaN(Number(form.stockQuantity))
              ? Number(form.stockQuantity)
              : undefined,
        });
      });
    }

    setVariants(generated);
    setConfirmReplaceVariantsOpen(false);
    showToast(`Generated ${generated.length} variant(s) automatically!`, 'success');
  };

  const handleAutoGenerateVariants = () => {
    const colors = colorsInput
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const sizes = sizesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (colors.length === 0 && sizes.length === 0) {
      showToast('Please enter some colors or sizes first to generate variants!', 'warning');
      return;
    }

    if (variants.length > 0) {
      setConfirmReplaceVariantsOpen(true);
      return;
    }

    runAutoGenerateVariants();
  };

  const handleVariantFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, variantId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingVariantId(variantId);
    try {
      const url = await uploadImageToCdn(file, 'uniqdrop_variants', undefined, { strictCdn: true });
      handleUpdateVariant(variantId, 'image', url);
      showToast('Variant image uploaded!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Error uploading variant image to Cloud CDN', 'error');
    } finally {
      setUploadingVariantId(null);
      if (variantFileInputRef.current) variantFileInputRef.current.value = '';
    }
  };

  // SEO Helpers
  const handleAutoGenerateSeoTitle = () => {
    if (!form.name) {
      showToast('Enter a product title first', 'warning');
      return;
    }
    const cleanBrand = form.brand ? ` | ${form.brand}` : '';
    const generated = `${form.name.trim()}${cleanBrand} – Buy Online in Bangladesh | UniqDrop`;
    setSeoTitle(generated.slice(0, 65));
    showToast('Generated optimized SEO title!', 'success');
  };

  const handleAutoGenerateSeoDesc = () => {
    const rawShort = shortEditorRef.current?.innerHTML || form.shortDescription || '';
    if (rawShort && rawShort.trim()) {
      const clean = stripHtmlToText(rawShort);
      if (clean) {
        setSeoDescription(clean.slice(0, 160));
        showToast('Generated SEO description from short summary!', 'success');
        return;
      }
    }
    if (form.fullDescription || editorRef.current?.innerHTML) {
      const raw = form.fullDescription || editorRef.current?.innerHTML || '';
      const clean = stripHtmlToText(raw);
      if (clean) {
        setSeoDescription(clean.slice(0, 160));
        showToast('Generated SEO description from detailed description!', 'success');
        return;
      }
    }
    const priceText = form.salePrice ? `at ৳${form.salePrice}` : '';
    setSeoDescription(`Buy authentic ${form.name || 'product'} ${priceText} in Bangladesh with fast cash on delivery and 7 days warranty on UniqDrop.`);
    showToast('Generated default SEO description!', 'info');
  };

  // Completeness Calculator
  const completeness = useMemo(() => {
    let score = 0;
    if (form.name && form.name.trim()) score += 20;
    if (form.salePrice && Number(form.salePrice) > 0) score += 20;
    if (form.images && form.images.length > 0) score += 20;
    if (form.fullDescription || editorRef.current?.innerHTML) score += 15;
    if (seoTitle && seoDescription) score += 15;
    if (form.category) score += 10;
    return Math.min(100, score);
  }, [form.name, form.salePrice, form.images, form.fullDescription, seoTitle, seoDescription, form.category]);

  // Submit Handler
  const handleFormSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!canSubmitProduct) {
      showToast(
        isEditMode
          ? 'You do not have permission to edit products.'
          : 'You do not have permission to create products.',
        'error'
      );
      return;
    }

    if (isUploadingMedia || uploadingVariantId) {
      showToast('Please wait for media uploads to finish', 'warning');
      return;
    }

    if (!form.name || !form.name.trim()) {
      showToast('Product title is required', 'error');
      return;
    }

    if (!form.category || !form.category.trim()) {
      showToast('Please select a category', 'error');
      return;
    }

    if (!form.salePrice || Number(form.salePrice) <= 0) {
      showToast('A valid sale price is required', 'error');
      return;
    }

    setIsSubmitting(true);

    try {
      const parsedFeatures = featuresInput
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const parsedSpecs = specPairs
        .filter((pair) => pair.key.trim())
        .map((pair) => ({ key: pair.key.trim(), value: pair.value.trim() }));

      const parsedTags = tagsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const parsedColors = colorsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const parsedSizes = sizesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const parsedSeoKeywords = seoKeywordsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const cleanedVariants: ProductVariant[] = variants
        .filter((v) => v && v.name && v.name.trim())
        .map((v, idx) => ({
          id: v.id || `var-${Date.now()}-${idx + 1}`,
          name: v.name.trim(),
          image: v.image?.trim() || undefined,
          price: v.price !== undefined && !isNaN(Number(v.price)) && Number(v.price) > 0 ? Number(v.price) : undefined,
          regularPrice: v.regularPrice !== undefined && !isNaN(Number(v.regularPrice)) && Number(v.regularPrice) > 0 ? Number(v.regularPrice) : undefined,
          sku: v.sku?.trim() || undefined,
          stockQuantity: v.stockQuantity !== undefined && !isNaN(Number(v.stockQuantity)) ? Number(v.stockQuantity) : undefined,
          color: v.color?.trim() || undefined,
          size: v.size?.trim() || undefined,
        }));

      const finalSlug = customSlug.trim() ? slugify(customSlug) : slugify(form.name);
      const finalSku = form.sku || generateSKUCode(form.category, form.name, products);

      const currentHtml = sanitizeProductRichHtml(
        isCodeView
          ? (form.fullDescription || '')
          : (editorRef.current ? editorRef.current.innerHTML : form.fullDescription || '')
      );
      const currentShortHtml = sanitizeProductRichHtml(
        isShortCodeView
          ? (form.shortDescription || '')
          : (shortEditorRef.current ? shortEditorRef.current.innerHTML : form.shortDescription || '')
      );

      // If user lacks stock:edit permission during Edit mode, preserve existing stock values so product metadata edits succeed cleanly
      const finalVariants: ProductVariant[] =
        isEditMode && !canEditStock
          ? cleanedVariants.map((v) => {
              const origVar = (initialProduct?.variants || []).find(
                (ov) => ov.id === v.id || (ov.sku && v.sku && ov.sku === v.sku)
              );
              return origVar ? { ...v, stockQuantity: origVar.stockQuantity } : { ...v, stockQuantity: undefined };
            })
          : cleanedVariants;

      // If variants are configured and have stock quantities, ensure total stock stays mathematically aligned with sum of variants
      const variantsHaveStock = finalVariants.length > 0 && finalVariants.some((v) => v.stockQuantity !== undefined);
      const resolvedStockQuantity =
        isEditMode && !canEditStock
          ? Number(initialProduct?.stockQuantity ?? 0)
          : variantsHaveStock
          ? finalVariants.reduce((sum, v) => sum + (Number(v.stockQuantity) || 0), 0)
          : (Number(form.stockQuantity) || 0);

      const payload: Partial<Product> = {
        ...form,
        brand: form.brand?.trim() || undefined,
        shortDescription: currentShortHtml?.trim() || '',
        fullDescription: currentHtml,
        slug: finalSlug,
        sku: finalSku,
        regularPrice: Number(form.regularPrice) || 0,
        salePrice: Number(form.salePrice) || 0,
        costPrice: Number(form.costPrice) || 0,
        stockQuantity: resolvedStockQuantity,
        lowStockThreshold:
          form.lowStockThreshold !== undefined &&
          form.lowStockThreshold !== null &&
          String(form.lowStockThreshold) !== '' &&
          !isNaN(Number(form.lowStockThreshold))
            ? Math.max(0, Number(form.lowStockThreshold))
            : 5,
        discountPercentage: calculatedDiscount,
        features: parsedFeatures,
        specifications: parsedSpecs,
        variants: finalVariants,
        variations: finalVariants,
        colors: parsedColors,
        sizes: parsedSizes,
        tags:
          !form.requireAdvanceDelivery && form.isFreeDelivery && !parsedTags.includes('free-delivery')
            ? [...parsedTags, 'free-delivery']
            : !form.requireAdvanceDelivery && form.isFreeDelivery
            ? parsedTags
            : parsedTags.filter((t) => t !== 'free-delivery'),
        seoTitle: seoTitle.trim() || undefined,
        seoDescription: seoDescription.trim() || undefined,
        seoKeywords: parsedSeoKeywords,
        isFreeDelivery: !form.requireAdvanceDelivery && Boolean(form.isFreeDelivery),
        isFreeShipping: !form.requireAdvanceDelivery && Boolean(form.isFreeDelivery),
        displayOrder:
          form.displayOrder !== undefined && form.displayOrder !== null && !isNaN(Number(form.displayOrder))
            ? Math.max(1, Math.round(Number(form.displayOrder)))
            : (initialProduct?.displayOrder !== undefined && initialProduct?.displayOrder !== null
                ? Number(initialProduct.displayOrder)
                : products.filter((p) => !p.isDeleted).length + 1),
        images: Array.isArray(form.images) ? form.images.filter((img) => Boolean(img && String(img).trim())) : [],
      };

      if (isEditMode && initialProduct?.id) {
        const success = await updateProduct(initialProduct.id, payload);
        if (!success) {
          setIsSubmitting(false);
          return;
        }
        lastLoadedIdRef.current = null;
        showToast('Product updated successfully.', 'success');
      } else {
        const created = await addProduct(payload);
        if (!created) {
          setIsSubmitting(false);
          return;
        }
        lastLoadedIdRef.current = null;
        showToast('Product saved successfully.', 'success');
      }

      if (onSuccess) {
        onSuccess();
      } else if (onBack) {
        onBack();
      }
    } catch (err: any) {
      console.error('Error saving product:', err);
      showToast(err?.message || 'Failed to save product', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!canSubmitProduct) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-8 sm:p-12 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <Package className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-slate-900">Permission Required</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {isEditMode
              ? 'Your admin role does not have permission to edit products.'
              : 'Your admin role does not have permission to add new products.'}
          </p>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
          >
            Back to Products
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 w-full">
      {/* Hidden File Inputs */}
      <input
        type="file"
        ref={imageFileInputRef}
        onChange={handleMultipleImageUpload}
        accept="image/*"
        multiple
        className="hidden"
      />
      <input
        type="file"
        ref={videoFileInputRef}
        onChange={handleVideoFileUpload}
        accept="video/mp4,video/webm,video/quicktime"
        className="hidden"
      />

      {/* TOP HEADER & ACTION BAR */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-none shrink-0">
            {isEditMode ? <Package className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" /> : <PackagePlus className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />}
          </div>
          <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug truncate">
            {isEditMode ? `Edit: ${initialProduct?.name || 'Product'}` : 'Add New Product'}
          </h1>
        </div>

        {/* Header Action Buttons */}
        <div className="flex items-center gap-2 sm:gap-2.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={onBack}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 min-w-[100px] sm:min-w-[110px] px-[15px] py-[9px] bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 rounded-xl font-semibold text-[13px] sm:text-sm transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            Discard
          </button>

          <button
            type="button"
            onClick={() => handleFormSubmit()}
            disabled={isSubmitting || isUploadingMedia}
            className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
              {isSubmitting ? (
                <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              )}
            </span>
            <span className="inline-flex items-center leading-none">
              {isSubmitting ? 'Saving...' : isEditMode ? 'Update Product' : 'Publish Product'}
            </span>
          </button>
        </div>
      </div>

      {/* Uploading progress notification banner */}
      {isUploadingMedia && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center gap-3 text-blue-800 text-sm font-semibold animate-pulse">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600 shrink-0" />
          <span>{uploadProgressText || 'Uploading media files to Cloud CDN, please wait...'}</span>
        </div>
      )}

      {/* MAIN TWO-COLUMN CONTENT GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* LEFT COLUMN: PRIMARY PRODUCT DETAILS (2 COLS) */}
        <div className="lg:col-span-2 space-y-6">
          {/* SECTION 1: BASIC INFO */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none space-y-4 sm:space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Package className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg text-[18px] font-bold text-slate-900">Basic Info</h2>
            </div>

            {/* Product Name */}
            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                Product Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={form.name || ''}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Wireless Noise Cancelling Smart Earbuds Pro"
                className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                required
              />
            </div>

            {/* URL Slug (Directly under Product Name) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm text-[14px] font-medium text-slate-700">
                  URL Slug
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setCustomSlug(slugify(form.name || ''));
                    setIsSlugLocked(false);
                    showToast('Reset slug from product name', 'info');
                  }}
                  className="text-xs font-medium text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Auto-generate
                </button>
              </div>
              <div className="flex items-center bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all">
                <span className="text-sm text-[14px] font-medium text-slate-400 select-none">
                  uniqdrop.shop/product/
                </span>
                <input
                  type="text"
                  value={customSlug}
                  onChange={(e) => {
                    setCustomSlug(sanitizeSlugInput(e.target.value));
                    setIsSlugLocked(true);
                  }}
                  onBlur={() => {
                    if (customSlug.trim()) {
                      setCustomSlug(slugify(customSlug));
                    }
                  }}
                  placeholder="slug"
                  className="flex-1 bg-transparent border-0 text-sm text-[14px] font-medium text-slate-900 focus:outline-none ml-1 placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Category & Subcategory */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Category
                </label>
                <div className="relative">
                  <select
                    value={form.category || ''}
                    onChange={(e) => {
                      const cat = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        category: cat,
                        subcategory: '',
                        sku:
                          !isEditMode && !isSkuManuallyEditedRef.current && cat
                            ? generateSKUCode(cat, prev.name, products)
                            : prev.sku || '',
                      }));
                    }}
                    className="w-full appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-[14px] font-medium text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all cursor-pointer h-[42px]"
                  >
                    <option value="">Select Category</option>
                    {form.category &&
                      !categories.some((c) => c.name.toLowerCase().trim() === form.category?.toLowerCase().trim()) && (
                        <option value={form.category}>{form.category} (Legacy)</option>
                      )}
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Subcategory
                </label>
                <div className="relative">
                  <select
                    value={form.subcategory || ''}
                    onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                    disabled={!form.category || subcategoriesList.length === 0}
                    className="w-full appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-[14px] font-medium text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all disabled:opacity-50 disabled:bg-slate-50 cursor-pointer h-[42px]"
                  >
                    <option value="">
                      {!form.category
                        ? 'Select Category first'
                        : subcategoriesList.length > 0
                        ? 'None / All Subcategories'
                        : 'No subcategories in this category'}
                    </option>
                    {subcategoriesList.map((sub, i) => (
                      <option key={i} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Brand (Left) & Display Order (Right) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Brand
                </label>
                <input
                  type="text"
                  list="uniqdrop-brand-suggestions"
                  value={form.brand || ''}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="e.g. Anker, Apple, Baseus, UniqDrop"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
                {registeredBrands.length > 0 && (
                  <datalist id="uniqdrop-brand-suggestions">
                    {registeredBrands.map((b) => (
                      <option key={b.id} value={b.name} />
                    ))}
                  </datalist>
                )}
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Display Order
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.displayOrder !== undefined && form.displayOrder !== null ? form.displayOrder : ''}
                  onChange={(e) => {
                    hasUserEditedOrderRef.current = true;
                    setForm({
                      ...form,
                      displayOrder: e.target.value === '' ? ('' as any) : Math.max(1, parseInt(e.target.value, 10) || 1),
                    });
                  }}
                  placeholder="e.g. 1, 2, 3..."
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>
            </div>

            {/* Short Description */}
            <div className="relative z-20">
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                Short Description
              </label>

              <div className="border border-slate-200 hover:border-slate-300 rounded-2xl focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all bg-white relative">
                {/* Short Description Toolbar */}
                <div
                  ref={shortToolbarRef}
                  className="bg-slate-50/90 border-b border-slate-200 p-1.5 sm:p-2 flex flex-wrap items-center gap-1.5 text-slate-700 rounded-t-2xl relative z-30"
                >
                  {/* GROUP 1: B, U, Eraser, A▾ */}
                  <div className="inline-flex items-center rounded-md border border-slate-300 bg-white divide-x divide-slate-200 shadow-none shrink-0">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleShortExecCommand('bold')}
                      className="h-7 w-7 flex items-center justify-center hover:bg-slate-50 text-slate-800 font-semibold text-xs cursor-pointer select-none transition-colors"
                      title="Bold (Ctrl+B)"
                    >
                      B
                    </button>

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleShortExecCommand('underline')}
                      className="h-7 w-7 flex items-center justify-center hover:bg-slate-50 text-slate-800 underline font-medium text-xs cursor-pointer select-none transition-colors"
                      title="Underline (Ctrl+U)"
                    >
                      U
                    </button>

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleShortClearFormatting}
                      className="h-7 w-7 flex items-center justify-center hover:bg-slate-50 text-slate-600 hover:text-rose-600 cursor-pointer select-none transition-colors"
                      title="Clear Formatting"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                    </button>

                    {/* Color Dropdown (A with yellow background) */}
                    <div className="relative">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          saveShortSelection();
                        }}
                        onClick={() => setActiveShortMenu((prev) => (prev === 'color' ? null : 'color'))}
                        className={`h-7 px-1.5 flex items-center gap-1 hover:bg-slate-50 transition-colors cursor-pointer select-none ${
                          activeShortMenu === 'color' ? 'bg-amber-50' : ''
                        }`}
                        title="Text & Highlight Color"
                      >
                        <span className="bg-yellow-300 text-slate-900 font-bold px-1 rounded-xs text-[11px] leading-tight">
                          A
                        </span>
                        <ChevronDown className="w-3 h-3 text-slate-400" />
                      </button>

                      {activeShortMenu === 'color' && (
                        <div className="absolute z-50 top-full mt-1.5 left-0 w-64 max-w-[calc(100vw-48px)] bg-white border border-slate-200 rounded-xl shadow-2xl p-3 space-y-3 animate-in fade-in zoom-in-95 duration-100">
                          {/* Tabs: Text vs Highlight */}
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                            <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs font-semibold">
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setShortColorTab('text')}
                                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                                  shortColorTab === 'text' ? 'bg-white text-slate-900 font-semibold' : 'text-slate-500'
                                }`}
                              >
                                Text Color
                              </button>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setShortColorTab('bg')}
                                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                                  shortColorTab === 'bg' ? 'bg-white text-slate-900 font-semibold' : 'text-slate-500'
                                }`}
                              >
                                Highlight
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveShortMenu(null)}
                              className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                              title="Close color palette"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {shortColorTab === 'text' ? (
                            <div className="space-y-2.5">
                              {/* 8-Column Seamless Spectrum Swatches Matrix */}
                              <div className="grid grid-cols-8 gap-0 border border-slate-200/90 rounded-lg overflow-hidden shadow-2xs">
                                {TEXT_COLOR_PALETTE.map((c) => {
                                  const isActive = shortCustomTextColor.toLowerCase() === c.color.toLowerCase();
                                  const isWhite = c.color.toLowerCase() === '#ffffff';
                                  return (
                                    <button
                                      key={c.color}
                                      type="button"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => {
                                        setShortCustomTextColor(c.color);
                                        handleShortApplyTextColor(c.color, true);
                                      }}
                                      style={{ backgroundColor: c.color }}
                                      className={`h-4.5 w-full transition-transform hover:scale-125 hover:z-20 cursor-pointer relative ${
                                        isWhite ? 'shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]' : ''
                                      } ${isActive ? 'ring-2 ring-blue-600 ring-inset z-10' : ''}`}
                                      title={`${c.name} (${c.color})`}
                                    />
                                  );
                                })}
                              </div>

                              {/* Custom Hex & Spectrum Input */}
                              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                                  <span>Custom Hex:</span>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      setShortCustomTextColor('#000000');
                                      handleShortApplyTextColor('#000000', true);
                                    }}
                                    className="text-[10px] text-blue-600 hover:text-blue-700 hover:underline cursor-pointer font-normal"
                                  >
                                    Reset to Default
                                  </button>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <div className="relative shrink-0 flex items-center">
                                    <input
                                      type="color"
                                      value={normalizeHexColor(shortCustomTextColor, '#000000')}
                                      onInput={(e) => {
                                        const val = (e.target as HTMLInputElement).value;
                                        setShortCustomTextColor(val);
                                      }}
                                      onChange={(e) => {
                                        setShortCustomTextColor(e.target.value);
                                      }}
                                      className="w-7 h-7 rounded-md border border-slate-200 cursor-pointer p-0.5 bg-white shadow-2xs hover:border-slate-300 transition-colors shrink-0"
                                      title="Open color spectrum picker"
                                    />
                                  </div>
                                  <div className="flex-1 flex items-center bg-slate-50 border border-slate-200 rounded-md px-2 py-1 focus-within:border-slate-800 focus-within:bg-white focus-within:ring-1 focus-within:ring-slate-800/10 transition-all">
                                    <span className="text-slate-400 font-mono text-xs select-none mr-0.5 font-normal">#</span>
                                    <input
                                      type="text"
                                      value={shortCustomTextColor.replace(/^#/, '')}
                                      onChange={(e) => {
                                        const clean = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
                                        setShortCustomTextColor('#' + clean);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          const finalHex = normalizeHexColor(shortCustomTextColor, '#000000');
                                          setShortCustomTextColor(finalHex);
                                          handleShortApplyTextColor(finalHex, true);
                                        }
                                      }}
                                      placeholder="000000"
                                      className="w-full bg-transparent font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none uppercase font-medium tracking-wider"
                                      maxLength={7}
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      const finalHex = normalizeHexColor(shortCustomTextColor, '#000000');
                                      setShortCustomTextColor(finalHex);
                                      handleShortApplyTextColor(finalHex, true);
                                    }}
                                    className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white font-normal text-xs rounded-md transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                                    title="Apply color and close popup"
                                  >
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span>Apply</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {/* Highlight Swatches */}
                              <div className="grid grid-cols-7 gap-1.5">
                                {HIGHLIGHT_PALETTE.map((c) => {
                                  const isActive = shortCustomBgColor.toLowerCase() === c.color.toLowerCase();
                                  const isClear = c.color === 'transparent';
                                  return (
                                    <button
                                      key={c.color}
                                      type="button"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => {
                                        setShortCustomBgColor(c.color);
                                        handleShortApplyHighlightColor(c.color, true);
                                      }}
                                      style={{ backgroundColor: isClear ? '#ffffff' : c.color }}
                                      className={`h-6 rounded-md border border-slate-200 hover:scale-105 active:scale-95 transition-all cursor-pointer text-[10px] font-medium text-slate-700 flex items-center justify-center ${
                                        isActive ? 'ring-2 ring-blue-500 ring-offset-1' : ''
                                      }`}
                                      title={c.name}
                                    >
                                      {isClear ? '✕' : 'A'}
                                    </button>
                                  );
                                })}
                              </div>

                              {/* Custom Highlight Hex */}
                              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                                  <span>Custom Highlight:</span>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      setShortCustomBgColor('transparent');
                                      handleShortApplyHighlightColor('transparent', true);
                                    }}
                                    className="text-[10px] text-blue-600 hover:text-blue-700 hover:underline cursor-pointer font-normal"
                                  >
                                    Remove Highlight
                                  </button>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <div className="relative shrink-0 flex items-center">
                                    <input
                                      type="color"
                                      value={normalizeHexColor(shortCustomBgColor, '#fef08a')}
                                      onInput={(e) => {
                                        const val = (e.target as HTMLInputElement).value;
                                        setShortCustomBgColor(val);
                                      }}
                                      onChange={(e) => {
                                        setShortCustomBgColor(e.target.value);
                                      }}
                                      className="w-7 h-7 rounded-md border border-slate-200 cursor-pointer p-0.5 bg-white shadow-2xs hover:border-slate-300 transition-colors shrink-0"
                                      title="Open highlight spectrum picker"
                                    />
                                  </div>
                                  <div className="flex-1 flex items-center bg-slate-50 border border-slate-200 rounded-md px-2 py-1 focus-within:border-slate-800 focus-within:bg-white focus-within:ring-1 focus-within:ring-slate-800/10 transition-all">
                                    <span className="text-slate-400 font-mono text-xs select-none mr-0.5 font-normal">#</span>
                                    <input
                                      type="text"
                                      value={shortCustomBgColor.replace(/^#/, '')}
                                      onChange={(e) => {
                                        const clean = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
                                        setShortCustomBgColor('#' + clean);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          const finalHex = normalizeHexColor(shortCustomBgColor, '#fef08a');
                                          setShortCustomBgColor(finalHex);
                                          handleShortApplyHighlightColor(finalHex, true);
                                        }
                                      }}
                                      placeholder="fef08a"
                                      className="w-full bg-transparent font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none uppercase font-medium tracking-wider"
                                      maxLength={7}
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      const finalHex = normalizeHexColor(shortCustomBgColor, '#fef08a');
                                      setShortCustomBgColor(finalHex);
                                      handleShortApplyHighlightColor(finalHex, true);
                                    }}
                                    className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white font-normal text-xs rounded-md transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                                    title="Apply highlight and close popup"
                                  >
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span>Apply</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* GROUP 2: Bullet, Numbered, Align▾ */}
                  <div className="inline-flex items-center rounded-md border border-slate-300 bg-white divide-x divide-slate-200 shadow-none shrink-0">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleShortExecCommand('insertUnorderedList')}
                      className="h-7 w-7 flex items-center justify-center hover:bg-slate-50 text-slate-700 cursor-pointer select-none transition-colors"
                      title="Bullet List"
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleShortExecCommand('insertOrderedList')}
                      className="h-7 w-7 flex items-center justify-center hover:bg-slate-50 text-slate-700 cursor-pointer select-none transition-colors"
                      title="Numbered List"
                    >
                      <ListOrdered className="w-3.5 h-3.5" />
                    </button>

                    {/* Alignment dropdown */}
                    <div className="relative">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          saveShortSelection();
                        }}
                        onClick={() => setActiveShortMenu((prev) => (prev === 'align' ? null : 'align'))}
                        className={`h-7 px-1.5 flex items-center gap-1 hover:bg-slate-50 transition-colors cursor-pointer select-none ${
                          activeShortMenu === 'align' ? 'bg-blue-50 text-blue-600' : 'text-slate-700'
                        }`}
                        title="Text Alignment"
                      >
                        {shortAlign === 'left' && <AlignLeft className="w-3.5 h-3.5" />}
                        {shortAlign === 'center' && <AlignCenter className="w-3.5 h-3.5" />}
                        {shortAlign === 'right' && <AlignRight className="w-3.5 h-3.5" />}
                        {shortAlign === 'justify' && <AlignJustify className="w-3.5 h-3.5" />}
                        <ChevronDown className="w-3 h-3 text-slate-400" />
                      </button>

                      {activeShortMenu === 'align' && (
                        <div className="absolute z-50 top-full mt-1.5 left-0 w-36 bg-white border border-slate-200 rounded-xl shadow-2xl p-1.5 space-y-0.5 animate-in fade-in zoom-in-95 duration-100">
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleShortSetAlignment('left')}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg cursor-pointer ${
                              shortAlign === 'left' ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <AlignLeft className="w-3.5 h-3.5" /> Left
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleShortSetAlignment('center')}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg cursor-pointer ${
                              shortAlign === 'center' ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <AlignCenter className="w-3.5 h-3.5" /> Center
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleShortSetAlignment('right')}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg cursor-pointer ${
                              shortAlign === 'right' ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <AlignRight className="w-3.5 h-3.5" /> Right
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleShortSetAlignment('justify')}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg cursor-pointer ${
                              shortAlign === 'justify' ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <AlignJustify className="w-3.5 h-3.5" /> Justify
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* GROUP 3: Link & Emoji */}
                  <div className="inline-flex items-center rounded-md border border-slate-300 bg-white divide-x divide-slate-200 shadow-none shrink-0">
                    {/* Link */}
                    <div className="relative">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          saveShortSelection();
                        }}
                        onClick={() => {
                          const sel = window.getSelection();
                          if (sel && sel.toString().trim()) {
                            setShortLinkModalText(sel.toString().trim());
                          }
                          setActiveShortMenu((prev) => (prev === 'link' ? null : 'link'));
                        }}
                        className={`h-7 w-7 flex items-center justify-center hover:bg-slate-50 cursor-pointer select-none transition-colors ${
                          activeShortMenu === 'link' ? 'bg-blue-50 text-blue-600' : 'text-slate-700'
                        }`}
                        title="Insert Link"
                      >
                        <LinkIcon className="w-3.5 h-3.5" />
                      </button>

                      {activeShortMenu === 'link' && (
                        <div className="absolute z-50 top-full mt-1.5 left-0 w-72 max-w-[calc(100vw-48px)] bg-white border border-slate-200 rounded-xl shadow-2xl p-3 space-y-2.5 animate-in fade-in zoom-in-95 duration-100">
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 text-xs font-bold text-slate-800">
                            <span className="flex items-center gap-1.5">
                              <LinkIcon className="w-3.5 h-3.5 text-blue-600" /> Insert Link
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveShortMenu(null)}
                              className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Link URL
                            </label>
                            <input
                              type="url"
                              value={shortLinkModalUrl}
                              onChange={(e) => setShortLinkModalUrl(e.target.value)}
                              placeholder="https://example.com"
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Display Text (optional)
                            </label>
                            <input
                              type="text"
                              value={shortLinkModalText}
                              onChange={(e) => setShortLinkModalText(e.target.value)}
                              placeholder="Click here"
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={shortLinkOpenNewTab}
                              onChange={(e) => setShortLinkOpenNewTab(e.target.checked)}
                              className="rounded border-slate-300 text-blue-600 focus:ring-0"
                            />
                            <span>Open link in new tab</span>
                          </label>
                          <div className="flex items-center justify-between pt-1 gap-2">
                            <button
                              type="button"
                              onClick={handleShortRemoveLink}
                              className="text-xs text-rose-600 hover:underline cursor-pointer"
                            >
                              Remove link
                            </button>
                            <button
                              type="button"
                              onClick={handleShortInsertLinkModal}
                              disabled={!shortLinkModalUrl.trim()}
                              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg cursor-pointer"
                            >
                              Insert Link
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Emoji Picker Popover */}
                    <div className="relative">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          saveShortSelection();
                        }}
                        onClick={() => setActiveShortMenu((prev) => (prev === 'emoji' ? null : 'emoji'))}
                        className={`h-7 w-7 flex items-center justify-center hover:bg-slate-50 cursor-pointer select-none transition-colors ${
                          activeShortMenu === 'emoji' ? 'bg-amber-100 text-amber-900' : 'text-slate-700'
                        }`}
                        title="Insert Emoji"
                      >
                        <Smile className="w-3.5 h-3.5 text-amber-500" />
                      </button>

                      {activeShortMenu === 'emoji' && (
                        <div className="absolute z-50 top-full mt-1.5 left-0 w-[275px] sm:w-80 max-w-[calc(100vw-48px)] bg-white border border-slate-200 rounded-xl shadow-2xl p-3 space-y-2.5 animate-in fade-in zoom-in-95 duration-100">
                          {/* Header */}
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                              <Smile className="w-3.5 h-3.5 text-amber-500" /> Choose Emoji
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveShortMenu(null)}
                              className="text-slate-400 hover:text-slate-600 p-0.5 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Category Tabs */}
                          <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none text-[11px] font-semibold">
                            {EMOJI_CATEGORIES.map((cat) => (
                              <button
                                key={cat.id}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setShortEmojiCategory(cat.id)}
                                className={`px-2.5 py-0.5 rounded-lg shrink-0 transition-colors cursor-pointer ${
                                  shortEmojiCategory === cat.id
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {cat.name}
                              </button>
                            ))}
                          </div>

                          {/* Emoji Grid */}
                          <div className="grid grid-cols-7 sm:grid-cols-8 gap-1 max-h-48 overflow-y-auto p-1 bg-slate-50/70 rounded-xl border border-slate-100 custom-scrollbar">
                            {displayShortEmojis.map((emoji, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleShortInsertEmoji(emoji)}
                                className="w-8 h-8 flex items-center justify-center text-lg hover:bg-white rounded-lg transition-transform active:scale-90 cursor-pointer select-none"
                                title={emoji}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* GROUP 4: Code View </> */}
                  <div className="inline-flex items-center rounded-md border border-slate-300 bg-white shadow-none shrink-0">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={toggleShortCodeView}
                      className={`h-7 px-2 flex items-center justify-center hover:bg-slate-50 cursor-pointer select-none font-mono text-xs font-semibold transition-colors rounded-md ${
                        isShortCodeView ? 'bg-blue-600 text-white' : 'text-slate-700'
                      }`}
                      title={isShortCodeView ? 'Switch to Visual Editor' : 'HTML Code View'}
                    >
                      &lt;/&gt;
                    </button>
                  </div>
                </div>

                {/* Short Description Editable Area or Code View */}
                {isShortCodeView ? (
                  <textarea
                    value={form.shortDescription || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, shortDescription: e.target.value }))}
                    className="w-full p-3 font-mono text-xs leading-relaxed bg-slate-900 text-emerald-300 focus:outline-none resize-y min-h-[90px] rounded-b-2xl"
                    placeholder="Brief 1-2 sentence highlight shown in product preview cards..."
                    spellCheck={false}
                  />
                ) : (
                  <div
                    ref={shortEditorRef}
                    contentEditable
                    suppressContentEditableWarning={true}
                    onPaste={(e) => {
                      e.preventDefault();
                      const html = e.clipboardData?.getData('text/html');
                      const text = e.clipboardData?.getData('text/plain') || '';
                      if (html && html.trim()) {
                        document.execCommand('insertHTML', false, sanitizeProductRichHtml(html));
                      } else if (text) {
                        document.execCommand('insertText', false, text);
                      }
                      if (shortEditorRef.current) {
                        setForm((prev) => ({ ...prev, shortDescription: shortEditorRef.current?.innerHTML }));
                      }
                    }}
                    onInput={() => {
                      if (shortEditorRef.current) {
                        setForm((prev) => ({ ...prev, shortDescription: shortEditorRef.current?.innerHTML }));
                      }
                    }}
                    className={`min-h-[90px] p-3 text-xs sm:text-sm text-slate-900 focus:outline-none bg-white resize-y overflow-auto rounded-b-2xl ${PRODUCT_PROSE_CLASS}`}
                    style={{ resize: 'vertical' }}
                    data-placeholder="Brief 1-2 sentence highlight shown in product preview cards and top of product page..."
                  />
                )}
              </div>
            </div>
          </div>

          {/* SECTION 3: RICH PRODUCT DESCRIPTION & SPECIFICATIONS */}
          <div className={`bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none space-y-4 sm:space-y-5 ${isFullscreen ? 'relative z-[99999]' : 'relative z-10'}`}>
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                <h2 className="text-lg text-[18px] font-bold text-slate-900">Description</h2>
              </div>

              {/* Mode Switch (Editor / Preview) */}
              <div className="flex bg-slate-100 rounded-lg p-0.5 border border-slate-200 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setDescTab('edit');
                    if (editorRef.current && (!editorRef.current.innerHTML || editorRef.current.innerHTML === '<p><br></p>') && form.fullDescription) {
                      editorRef.current.innerHTML = sanitizeProductRichHtml(form.fullDescription);
                    }
                  }}
                  className={`px-2.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                    descTab === 'edit' ? 'bg-white text-slate-900 border border-slate-200/60' : 'text-slate-500'
                  }`}
                >
                  Editor
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (editorRef.current) {
                      const html = editorRef.current.innerHTML;
                      setForm((prev) => ({ ...prev, fullDescription: html }));
                    }
                    setDescTab('preview');
                  }}
                  className={`px-2.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                    descTab === 'preview' ? 'bg-white text-slate-900 border border-slate-200/60' : 'text-slate-500'
                  }`}
                >
                  Preview
                </button>
              </div>
            </div>

            {/* Rich Text Editor Body */}
            <div
              ref={editorContainerRef}
              className={`${descTab === 'edit' ? '' : 'hidden'} ${
                isFullscreen
                  ? 'fixed inset-0 z-[99999] bg-white flex flex-col p-4 sm:p-6 overflow-hidden w-screen h-screen'
                  : 'border border-slate-200 hover:border-slate-300 rounded-2xl focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all bg-white relative'
              }`}
            >
                {/* Fullscreen Header */}
                {isFullscreen && (
                  <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-200 shrink-0 bg-white">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-800">Fullscreen Description Editor</span>
                      {form.name && <span className="text-xs text-slate-500 font-medium">({form.name})</span>}
                    </div>
                    <button
                      type="button"
                      onClick={handleExitFullscreen}
                      className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold text-slate-700 transition-colors cursor-pointer border border-slate-200"
                    >
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span>Exit Fullscreen (Esc)</span>
                    </button>
                  </div>
                )}

                {/* Hidden File Input for Image Upload */}
                <input
                  type="file"
                  ref={editorImageFileInputRef}
                  accept="image/*"
                  onChange={handleEditorImageUpload}
                  className="hidden"
                />

                {/* Reference Image Styled Toolbar */}
                <div
                  ref={editorToolbarRef}
                  className="bg-slate-50/90 border-b border-slate-200 p-2 sm:p-2.5 flex flex-wrap items-center gap-2 text-slate-700 rounded-t-2xl shrink-0 relative z-30"
                >
                  {/* GROUP 1: Text Format Dropdown (Normal, Quote, Code, Header 1-6) */}
                  <div className="relative inline-flex items-center rounded-md border border-slate-300 bg-white shadow-none shrink-0">
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        saveSelection();
                      }}
                      onClick={() => setActiveEditorMenu((prev) => (prev === 'magic' ? null : 'magic'))}
                      className={`h-8 px-2 flex items-center gap-1.5 transition-colors cursor-pointer rounded-md ${
                        activeEditorMenu === 'magic'
                          ? 'bg-slate-200 text-slate-900 font-medium'
                          : 'bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                      title="Format: Normal, Quote, Code, Headers"
                    >
                      <Wand2 className="w-4 h-4 text-slate-800" />
                      <span className="text-[8px] text-slate-700 leading-none select-none font-bold">▼</span>
                    </button>

                    {/* Minimal Format Dropdown Menu */}
                    {activeEditorMenu === 'magic' && (
                      <div className="absolute z-50 top-full mt-1.5 left-0 w-36 bg-white border border-slate-200 rounded-xl shadow-2xl py-1 animate-in fade-in zoom-in-95 duration-100">
                        {[
                          { label: 'Normal', tag: 'p' },
                          { label: 'Quote', tag: 'blockquote' },
                          { label: 'Code', tag: 'pre' },
                          { label: 'Header 1', tag: 'h1' },
                          { label: 'Header 2', tag: 'h2' },
                          { label: 'Header 3', tag: 'h3' },
                          { label: 'Header 4', tag: 'h4' },
                          { label: 'Header 5', tag: 'h5' },
                          { label: 'Header 6', tag: 'h6' },
                        ].map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSetHeading(item.tag as HeadingTag);
                            }}
                            className="w-full text-left px-3.5 py-1.5 text-sm font-normal text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer select-none"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* GROUP 2: B, U, Eraser, A▾ */}
                  <div className="inline-flex items-center rounded-md border border-slate-300 bg-white divide-x divide-slate-200 shadow-none shrink-0">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleExecCommand('bold')}
                      className="h-8 w-8 flex items-center justify-center hover:bg-slate-50 text-slate-800 font-semibold text-sm cursor-pointer select-none transition-colors"
                      title="Bold (Ctrl+B)"
                    >
                      B
                    </button>

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleExecCommand('underline')}
                      className="h-8 w-8 flex items-center justify-center hover:bg-slate-50 text-slate-800 underline font-medium text-sm cursor-pointer select-none transition-colors"
                      title="Underline (Ctrl+U)"
                    >
                      U
                    </button>

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleClearFormatting}
                      className="h-8 w-8 flex items-center justify-center hover:bg-slate-50 text-slate-600 hover:text-rose-600 cursor-pointer select-none transition-colors"
                      title="Clear Formatting"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                    </button>

                    {/* Color Dropdown (A with yellow background) */}
                    <div className="relative">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          saveSelection();
                        }}
                        onClick={() => setActiveEditorMenu((prev) => (prev === 'color' ? null : 'color'))}
                        className={`h-8 px-2 flex items-center gap-1 hover:bg-slate-50 transition-colors cursor-pointer select-none ${
                          activeEditorMenu === 'color' ? 'bg-amber-50' : ''
                        }`}
                        title="Text & Highlight Color"
                      >
                        <span className="bg-yellow-300 text-slate-900 font-bold px-1 rounded-xs text-xs leading-tight">
                          A
                        </span>
                        <ChevronDown className="w-3 h-3 text-slate-400" />
                      </button>

                      {activeEditorMenu === 'color' && (
                        <div className="absolute z-50 top-full mt-1.5 left-0 w-64 max-w-[calc(100vw-48px)] bg-white border border-slate-200 rounded-xl shadow-2xl p-3 space-y-3 animate-in fade-in zoom-in-95 duration-100">
                          {/* Tabs: Text vs Highlight */}
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                            <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs font-semibold">
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setColorTab('text')}
                                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                                  colorTab === 'text' ? 'bg-white text-slate-900 font-semibold' : 'text-slate-500'
                                }`}
                              >
                                Text Color
                              </button>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setColorTab('bg')}
                                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                                  colorTab === 'bg' ? 'bg-white text-slate-900 font-semibold' : 'text-slate-500'
                                }`}
                              >
                                Highlight
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveEditorMenu(null)}
                              className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                              title="Close color palette"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {colorTab === 'text' ? (
                            <div className="space-y-2.5">
                              {/* 8-Column Seamless Spectrum Swatches Matrix */}
                              <div className="grid grid-cols-8 gap-0 border border-slate-200/90 rounded-lg overflow-hidden shadow-2xs">
                                {TEXT_COLOR_PALETTE.map((c) => {
                                  const isActive = customTextColor.toLowerCase() === c.color.toLowerCase();
                                  const isWhite = c.color.toLowerCase() === '#ffffff';
                                  return (
                                    <button
                                      key={c.color}
                                      type="button"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => {
                                        setCustomTextColor(c.color);
                                        handleApplyTextColor(c.color, true);
                                      }}
                                      style={{ backgroundColor: c.color }}
                                      className={`h-4.5 w-full transition-transform hover:scale-125 hover:z-20 cursor-pointer relative ${
                                        isWhite ? 'shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]' : ''
                                      } ${isActive ? 'ring-2 ring-blue-600 ring-inset z-10' : ''}`}
                                      title={`${c.name} (${c.color})`}
                                    />
                                  );
                                })}
                              </div>

                              {/* Custom Hex & Spectrum Input */}
                              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                                  <span>Custom Hex:</span>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      setCustomTextColor('#000000');
                                      handleApplyTextColor('#000000', true);
                                    }}
                                    className="text-[10px] text-blue-600 hover:text-blue-700 hover:underline cursor-pointer font-normal"
                                  >
                                    Reset to Default
                                  </button>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <div className="relative shrink-0 flex items-center">
                                    <input
                                      type="color"
                                      value={normalizeHexColor(customTextColor, '#000000')}
                                      onInput={(e) => {
                                        const val = (e.target as HTMLInputElement).value;
                                        setCustomTextColor(val);
                                      }}
                                      onChange={(e) => {
                                        setCustomTextColor(e.target.value);
                                      }}
                                      className="w-7 h-7 rounded-md border border-slate-200 cursor-pointer p-0.5 bg-white shadow-2xs hover:border-slate-300 transition-colors shrink-0"
                                      title="Open color spectrum picker"
                                    />
                                  </div>
                                  <div className="flex-1 flex items-center bg-slate-50 border border-slate-200 rounded-md px-2 py-1 focus-within:border-slate-800 focus-within:bg-white focus-within:ring-1 focus-within:ring-slate-800/10 transition-all">
                                    <span className="text-slate-400 font-mono text-xs select-none mr-0.5 font-normal">#</span>
                                    <input
                                      type="text"
                                      value={customTextColor.replace(/^#/, '')}
                                      onChange={(e) => {
                                        const clean = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
                                        setCustomTextColor('#' + clean);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          const finalHex = normalizeHexColor(customTextColor, '#000000');
                                          setCustomTextColor(finalHex);
                                          handleApplyTextColor(finalHex, true);
                                        }
                                      }}
                                      placeholder="000000"
                                      className="w-full bg-transparent font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none uppercase font-medium tracking-wider"
                                      maxLength={7}
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      const finalHex = normalizeHexColor(customTextColor, '#000000');
                                      setCustomTextColor(finalHex);
                                      handleApplyTextColor(finalHex, true);
                                    }}
                                    className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white font-normal text-xs rounded-md transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                                    title="Apply color and close popup"
                                  >
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span>Apply</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {/* Highlight Swatches */}
                              <div className="grid grid-cols-7 gap-1.5">
                                {HIGHLIGHT_PALETTE.map((c) => {
                                  const isActive = customBgColor.toLowerCase() === c.color.toLowerCase();
                                  const isClear = c.color === 'transparent';
                                  return (
                                    <button
                                      key={c.color}
                                      type="button"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => {
                                        setCustomBgColor(c.color);
                                        handleApplyHighlightColor(c.color, true);
                                      }}
                                      style={{ backgroundColor: isClear ? '#ffffff' : c.color }}
                                      className={`h-6 rounded-md border border-slate-200 hover:scale-105 active:scale-95 transition-all cursor-pointer text-[10px] font-medium text-slate-700 flex items-center justify-center ${
                                        isActive ? 'ring-2 ring-blue-500 ring-offset-1' : ''
                                      }`}
                                      title={c.name}
                                    >
                                      {isClear ? '✕' : 'A'}
                                    </button>
                                  );
                                })}
                              </div>

                              {/* Custom Highlight Hex */}
                              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                                  <span>Custom Highlight:</span>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      setCustomBgColor('transparent');
                                      handleApplyHighlightColor('transparent', true);
                                    }}
                                    className="text-[10px] text-blue-600 hover:text-blue-700 hover:underline cursor-pointer font-normal"
                                  >
                                    Remove Highlight
                                  </button>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <div className="relative shrink-0 flex items-center">
                                    <input
                                      type="color"
                                      value={normalizeHexColor(customBgColor, '#fef08a')}
                                      onInput={(e) => {
                                        const val = (e.target as HTMLInputElement).value;
                                        setCustomBgColor(val);
                                      }}
                                      onChange={(e) => {
                                        setCustomBgColor(e.target.value);
                                      }}
                                      className="w-7 h-7 rounded-md border border-slate-200 cursor-pointer p-0.5 bg-white shadow-2xs hover:border-slate-300 transition-colors shrink-0"
                                      title="Open highlight spectrum picker"
                                    />
                                  </div>
                                  <div className="flex-1 flex items-center bg-slate-50 border border-slate-200 rounded-md px-2 py-1 focus-within:border-slate-800 focus-within:bg-white focus-within:ring-1 focus-within:ring-slate-800/10 transition-all">
                                    <span className="text-slate-400 font-mono text-xs select-none mr-0.5 font-normal">#</span>
                                    <input
                                      type="text"
                                      value={customBgColor.replace(/^#/, '')}
                                      onChange={(e) => {
                                        const clean = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
                                        setCustomBgColor('#' + clean);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          const finalHex = normalizeHexColor(customBgColor, '#fef08a');
                                          setCustomBgColor(finalHex);
                                          handleApplyHighlightColor(finalHex, true);
                                        }
                                      }}
                                      placeholder="fef08a"
                                      className="w-full bg-transparent font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none uppercase font-medium tracking-wider"
                                      maxLength={7}
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      const finalHex = normalizeHexColor(customBgColor, '#fef08a');
                                      setCustomBgColor(finalHex);
                                      handleApplyHighlightColor(finalHex, true);
                                    }}
                                    className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white font-normal text-xs rounded-md transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                                    title="Apply highlight and close popup"
                                  >
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span>Apply</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* GROUP 3: Bullet, Numbered, Align▾ */}
                  <div className="inline-flex items-center rounded-md border border-slate-300 bg-white divide-x divide-slate-200 shadow-none shrink-0">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleExecCommand('insertUnorderedList')}
                      className="h-8 w-8 flex items-center justify-center hover:bg-slate-50 text-slate-700 cursor-pointer select-none transition-colors"
                      title="Bullet List"
                    >
                      <List className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleExecCommand('insertOrderedList')}
                      className="h-8 w-8 flex items-center justify-center hover:bg-slate-50 text-slate-700 cursor-pointer select-none transition-colors"
                      title="Numbered List"
                    >
                      <ListOrdered className="w-4 h-4" />
                    </button>

                    {/* Alignment dropdown */}
                    <div className="relative">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          saveSelection();
                        }}
                        onClick={() => setActiveEditorMenu((prev) => (prev === 'align' ? null : 'align'))}
                        className={`h-8 px-2 flex items-center gap-1 hover:bg-slate-50 transition-colors cursor-pointer select-none ${
                          activeEditorMenu === 'align' ? 'bg-blue-50 text-blue-600' : 'text-slate-700'
                        }`}
                        title="Text Alignment"
                      >
                        {editorAlign === 'left' && <AlignLeft className="w-4 h-4" />}
                        {editorAlign === 'center' && <AlignCenter className="w-4 h-4" />}
                        {editorAlign === 'right' && <AlignRight className="w-4 h-4" />}
                        {editorAlign === 'justify' && <AlignJustify className="w-4 h-4" />}
                        <ChevronDown className="w-3 h-3 text-slate-400" />
                      </button>

                      {activeEditorMenu === 'align' && (
                        <div className="absolute z-50 top-full mt-1.5 left-0 w-36 bg-white border border-slate-200 rounded-xl shadow-2xl p-1.5 space-y-0.5 animate-in fade-in zoom-in-95 duration-100">
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSetAlignment('left')}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg cursor-pointer ${
                              editorAlign === 'left' ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <AlignLeft className="w-3.5 h-3.5" /> Left
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSetAlignment('center')}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg cursor-pointer ${
                              editorAlign === 'center' ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <AlignCenter className="w-3.5 h-3.5" /> Center
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSetAlignment('right')}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg cursor-pointer ${
                              editorAlign === 'right' ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <AlignRight className="w-3.5 h-3.5" /> Right
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSetAlignment('justify')}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg cursor-pointer ${
                              editorAlign === 'justify' ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <AlignJustify className="w-3.5 h-3.5" /> Justify
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* GROUP 4: Table Grid▾ */}
                  <div className="relative inline-flex items-center rounded-md border border-slate-300 bg-white shadow-none shrink-0">
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        saveSelection();
                      }}
                      onClick={() => setActiveEditorMenu((prev) => (prev === 'table' ? null : 'table'))}
                      className={`h-8 px-2.5 flex items-center gap-1 hover:bg-slate-50 transition-colors cursor-pointer rounded-md ${
                        activeEditorMenu === 'table' ? 'bg-blue-50 text-blue-600' : 'text-slate-700'
                      }`}
                      title="Insert Table Grid"
                    >
                      <TableIcon className="w-4 h-4" />
                      <ChevronDown className="w-3 h-3 text-slate-400" />
                    </button>

                    {/* Table Popover */}
                    {activeEditorMenu === 'table' && (
                      <div className="absolute z-50 top-full mt-1.5 left-0 w-72 max-w-[calc(100vw-48px)] bg-white border border-slate-200 rounded-xl shadow-2xl p-3 animate-in fade-in zoom-in-95 duration-100">
                        <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-slate-100 text-xs font-bold text-slate-800">
                          <span className="flex items-center gap-1.5">
                            <TableIcon className="w-3.5 h-3.5 text-blue-600" /> Insert Table
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveEditorMenu(null)}
                            className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Interactive 8x6 Grid */}
                        <div
                          className="grid grid-cols-8 gap-1 p-1 bg-slate-50 border border-slate-200 rounded-lg mb-1.5"
                          onMouseLeave={() => setTableHover({ rows: 0, cols: 0 })}
                        >
                          {[1, 2, 3, 4, 5, 6].map((row) =>
                            [1, 2, 3, 4, 5, 6, 7, 8].map((col) => {
                              const isHovered = row <= tableHover.rows && col <= tableHover.cols;
                              return (
                                <button
                                  key={`${row}-${col}`}
                                  type="button"
                                  onMouseEnter={() => setTableHover({ rows: row, cols: col })}
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleInsertTable(row, col);
                                  }}
                                  className={`h-5 rounded-xs border transition-colors cursor-pointer ${
                                    isHovered
                                      ? 'bg-blue-500 border-blue-600'
                                      : 'bg-white border-slate-300 hover:border-blue-400'
                                  }`}
                                  title={`${col} Columns × ${row} Rows`}
                                />
                              );
                            })
                          )}
                        </div>

                        <div className="text-[11px] font-semibold text-center text-slate-600 mb-2">
                          {tableHover.rows > 0 && tableHover.cols > 0
                            ? `${tableHover.cols} Columns × ${tableHover.rows} Rows`
                            : 'Hover grid or enter custom size below'}
                        </div>

                        {/* Custom Size Input */}
                        <div className="pt-2 border-t border-slate-100">
                          <div className="text-[11px] font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                            <span>Custom Columns:</span>
                            <span className="text-[10px] text-slate-400 font-normal">Up to 20 cols</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <div className="flex-1 flex items-center bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                              <span className="text-[10px] text-slate-400 font-semibold mr-1">R:</span>
                              <input
                                type="number"
                                min={1}
                                max={50}
                                value={customTableRows}
                                onChange={(e) => setCustomTableRows(Math.max(1, Math.min(50, parseInt(e.target.value) || 1)))}
                                className="w-full bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                                title="Number of Rows"
                              />
                            </div>
                            <span className="text-slate-400 text-xs font-bold">×</span>
                            <div className="flex-1 flex items-center bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                              <span className="text-[10px] text-slate-400 font-semibold mr-1">C:</span>
                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={customTableCols}
                                onChange={(e) => setCustomTableCols(Math.max(1, Math.min(20, parseInt(e.target.value) || 1)))}
                                className="w-full bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                                title="Number of Columns"
                              />
                            </div>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => handleInsertTable(customTableRows, customTableCols)}
                              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer transition-colors"
                            >
                              Insert
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* GROUP 5: Media & Links (+ Emoji) */}
                  <div className="inline-flex items-center rounded-md border border-slate-300 bg-white divide-x divide-slate-200 shadow-none shrink-0">
                    {/* Link */}
                    <div className="relative">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          saveSelection();
                        }}
                        onClick={() => {
                          const sel = window.getSelection();
                          if (sel && sel.toString().trim()) {
                            setLinkModalText(sel.toString().trim());
                          }
                          setActiveEditorMenu((prev) => (prev === 'link' ? null : 'link'));
                        }}
                        className={`h-8 w-8 flex items-center justify-center hover:bg-slate-50 cursor-pointer select-none transition-colors ${
                          activeEditorMenu === 'link' ? 'bg-blue-50 text-blue-600' : 'text-slate-700'
                        }`}
                        title="Insert Link"
                      >
                        <LinkIcon className="w-4 h-4" />
                      </button>

                      {activeEditorMenu === 'link' && (
                        <div className="absolute z-50 top-full mt-1.5 left-0 w-72 max-w-[calc(100vw-48px)] bg-white border border-slate-200 rounded-xl shadow-2xl p-3 space-y-2.5 animate-in fade-in zoom-in-95 duration-100">
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 text-xs font-bold text-slate-800">
                            <span className="flex items-center gap-1.5">
                              <LinkIcon className="w-3.5 h-3.5 text-blue-600" /> Insert Hyperlink
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveEditorMenu(null)}
                              className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Link URL
                            </label>
                            <input
                              type="url"
                              value={linkModalUrl}
                              onChange={(e) => setLinkModalUrl(e.target.value)}
                              placeholder="https://example.com"
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Display Text (optional)
                            </label>
                            <input
                              type="text"
                              value={linkModalText}
                              onChange={(e) => setLinkModalText(e.target.value)}
                              placeholder="Click here"
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={linkOpenNewTab}
                              onChange={(e) => setLinkOpenNewTab(e.target.checked)}
                              className="rounded border-slate-300 text-blue-600 focus:ring-0"
                            />
                            <span>Open link in new tab</span>
                          </label>
                          <div className="flex items-center justify-between pt-1 gap-2">
                            <button
                              type="button"
                              onClick={handleRemoveLink}
                              className="text-xs text-rose-600 hover:underline cursor-pointer"
                            >
                              Remove link
                            </button>
                            <button
                              type="button"
                              onClick={handleInsertLinkModal}
                              disabled={!linkModalUrl.trim()}
                              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg cursor-pointer"
                            >
                              Insert Link
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Image */}
                    <div className="relative">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          saveSelection();
                        }}
                        onClick={() => setActiveEditorMenu((prev) => (prev === 'image' ? null : 'image'))}
                        className={`h-8 w-8 flex items-center justify-center hover:bg-slate-50 cursor-pointer select-none transition-colors ${
                          activeEditorMenu === 'image' ? 'bg-blue-50 text-blue-600' : 'text-slate-700'
                        }`}
                        title="Insert Image into Description"
                      >
                        <ImageIcon className="w-4 h-4" />
                      </button>

                      {activeEditorMenu === 'image' && (
                        <div className="absolute z-50 top-full mt-1.5 left-0 w-72 max-w-[calc(100vw-48px)] bg-white border border-slate-200 rounded-xl shadow-2xl p-3 space-y-3 animate-in fade-in zoom-in-95 duration-100">
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 text-xs font-bold text-slate-800">
                            <span className="flex items-center gap-1.5">
                              <ImageIcon className="w-3.5 h-3.5 text-blue-600" /> Insert Image
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveEditorMenu(null)}
                              className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Option 1: URL */}
                          <div className="space-y-1.5">
                            <label className="block text-[11px] font-semibold text-slate-700">
                              Image Web URL
                            </label>
                            <div className="flex gap-1.5">
                              <input
                                type="url"
                                value={editorImageUrlInput}
                                onChange={(e) => setEditorImageUrlInput(e.target.value)}
                                placeholder="https://example.com/photo.jpg"
                                className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-blue-500"
                              />
                              <button
                                type="button"
                                onClick={handleInsertImageUrl}
                                disabled={!editorImageUrlInput.trim()}
                                className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg cursor-pointer"
                              >
                                Insert
                              </button>
                            </div>
                          </div>

                          <div className="relative flex py-1 items-center">
                            <div className="flex-grow border-t border-slate-200"></div>
                            <span className="flex-shrink mx-2 text-[10px] uppercase font-bold text-slate-400">OR</span>
                            <div className="flex-grow border-t border-slate-200"></div>
                          </div>

                          {/* Option 2: Upload Device File */}
                          <button
                            type="button"
                            disabled={isUploadingEditorImage}
                            onClick={() => editorImageFileInputRef.current?.click()}
                            className="w-full py-2 px-3 border border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/50 rounded-xl flex items-center justify-center gap-2 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
                          >
                            {isUploadingEditorImage ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                                <span>Uploading to CDN...</span>
                              </>
                            ) : (
                              <>
                                <UploadCloud className="w-4 h-4 text-blue-600" />
                                <span>Upload Image from Device</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Video */}
                    <div className="relative">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          saveSelection();
                        }}
                        onClick={() => setActiveEditorMenu((prev) => (prev === 'video' ? null : 'video'))}
                        className={`h-8 w-8 flex items-center justify-center hover:bg-slate-50 cursor-pointer select-none transition-colors ${
                          activeEditorMenu === 'video' ? 'bg-blue-50 text-blue-600' : 'text-slate-700'
                        }`}
                        title="Embed Video into Description"
                      >
                        <Video className="w-4 h-4" />
                      </button>

                      {activeEditorMenu === 'video' && (
                        <div className="absolute z-50 top-full mt-1.5 left-0 w-72 max-w-[calc(100vw-48px)] bg-white border border-slate-200 rounded-xl shadow-2xl p-3 space-y-2.5 animate-in fade-in zoom-in-95 duration-100">
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 text-xs font-bold text-slate-800">
                            <span className="flex items-center gap-1.5">
                              <Video className="w-3.5 h-3.5 text-blue-600" /> Embed Video
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveEditorMenu(null)}
                              className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Video URL (YouTube, Vimeo or MP4)
                            </label>
                            <input
                              type="url"
                              value={editorVideoUrlInput}
                              onChange={(e) => setEditorVideoUrlInput(e.target.value)}
                              placeholder="https://www.youtube.com/watch?v=..."
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <p className="text-[11px] text-slate-500 leading-normal">
                            Embed responsive YouTube videos or direct MP4 files right inside the description.
                          </p>
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              onClick={handleInsertVideoUrl}
                              disabled={!editorVideoUrlInput.trim()}
                              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg cursor-pointer"
                            >
                              Embed Video
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Emoji Picker Popover */}
                    <div className="relative">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          saveSelection();
                        }}
                        onClick={() => setActiveEditorMenu((prev) => (prev === 'emoji' ? null : 'emoji'))}
                        className={`h-8 w-8 flex items-center justify-center hover:bg-slate-50 cursor-pointer select-none transition-colors ${
                          activeEditorMenu === 'emoji' ? 'bg-amber-100 text-amber-900' : 'text-slate-700'
                        }`}
                        title="Insert Emoji"
                      >
                        <Smile className="w-4 h-4 text-amber-500" />
                      </button>

                      {activeEditorMenu === 'emoji' && (
                        <div className="absolute z-50 top-full mt-1.5 left-0 sm:left-auto sm:right-0 w-[275px] sm:w-80 max-w-[calc(100vw-48px)] bg-white border border-slate-200 rounded-xl shadow-2xl p-3 space-y-2.5 animate-in fade-in zoom-in-95 duration-100">
                          {/* Header */}
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                              <Smile className="w-3.5 h-3.5 text-amber-500" /> Choose Emoji
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveEditorMenu(null)}
                              className="text-slate-400 hover:text-slate-600 p-0.5 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Category Tabs */}
                          <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none text-[11px] font-semibold">
                            {EMOJI_CATEGORIES.map((cat) => (
                              <button
                                key={cat.id}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setEmojiCategory(cat.id)}
                                className={`px-2.5 py-0.5 rounded-lg shrink-0 transition-colors cursor-pointer ${
                                  emojiCategory === cat.id
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {cat.name}
                              </button>
                            ))}
                          </div>

                          {/* Emoji Grid */}
                          <div className="grid grid-cols-7 sm:grid-cols-8 gap-1 max-h-48 overflow-y-auto p-1 bg-slate-50/70 rounded-xl border border-slate-100 custom-scrollbar">
                            {displayEmojis.map((emoji, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleInsertEmoji(emoji)}
                                className="w-8 h-8 flex items-center justify-center text-lg hover:bg-white rounded-lg transition-transform active:scale-90 cursor-pointer select-none"
                                title={emoji}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* GROUP 6: Fullscreen, Horizontal Line, Code View </>, Help ? */}
                  <div className="inline-flex items-center rounded-md border border-slate-300 bg-white divide-x divide-slate-200 shadow-none shrink-0">
                    {/* Fullscreen */}
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={toggleFullscreen}
                      className={`h-8 w-8 flex items-center justify-center hover:bg-slate-50 cursor-pointer select-none transition-colors ${
                        isFullscreen ? 'bg-blue-50 text-blue-600' : 'text-slate-700'
                      }`}
                      title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Fullscreen Editor'}
                    >
                      {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                    </button>

                    {/* Horizontal Line Divider */}
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        saveSelection();
                      }}
                      onClick={handleInsertHorizontalRule}
                      className="h-8 w-8 flex items-center justify-center hover:bg-slate-50 text-slate-700 hover:text-slate-900 cursor-pointer select-none transition-colors"
                      title="Insert Horizontal Line (Divider)"
                    >
                      <Minus className="w-4 h-4 stroke-[2.5]" />
                    </button>

                    {/* Code View </> */}
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={toggleCodeView}
                      className={`h-8 px-2 flex items-center justify-center hover:bg-slate-50 cursor-pointer select-none font-mono text-xs font-semibold transition-colors ${
                        isCodeView ? 'bg-blue-600 text-white' : 'text-slate-700'
                      }`}
                      title={isCodeView ? 'Switch to Visual Editor' : 'HTML Code View'}
                    >
                      &lt;/&gt;
                    </button>

                    {/* Help ? */}
                    <div className="relative">
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setActiveEditorMenu((prev) => (prev === 'help' ? null : 'help'))}
                        className={`h-8 w-8 flex items-center justify-center hover:bg-slate-50 cursor-pointer select-none font-semibold text-sm transition-colors ${
                          activeEditorMenu === 'help' ? 'bg-blue-50 text-blue-600' : 'text-slate-700'
                        }`}
                        title="Formatting Help & Shortcuts"
                      >
                        ?
                      </button>

                      {activeEditorMenu === 'help' && (
                        <div className="absolute z-50 top-full mt-1.5 right-0 w-72 max-w-[calc(100vw-48px)] bg-white border border-slate-200 rounded-xl shadow-2xl p-3 space-y-2.5 animate-in fade-in zoom-in-95 duration-100">
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 text-xs font-bold text-slate-800">
                            <span className="flex items-center gap-1.5">
                              <HelpCircle className="w-3.5 h-3.5 text-blue-600" /> Editor Shortcuts & Tips
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveEditorMenu(null)}
                              className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="text-xs space-y-1.5 text-slate-600">
                            <div className="flex justify-between items-center py-0.5">
                              <span>Bold text</span>
                              <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">Ctrl + B</span>
                            </div>
                            <div className="flex justify-between items-center py-0.5">
                              <span>Underline</span>
                              <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">Ctrl + U</span>
                            </div>
                            <div className="flex justify-between items-center py-0.5">
                              <span>Single Line Break</span>
                              <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">Shift + Enter</span>
                            </div>
                            <div className="flex justify-between items-center py-0.5">
                              <span>New Paragraph</span>
                              <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">Enter</span>
                            </div>
                            <div className="flex justify-between items-center py-0.5">
                              <span>Toggle HTML Code</span>
                              <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">&lt;/&gt; button</span>
                            </div>
                            <div className="flex justify-between items-center py-0.5">
                              <span>Horizontal Divider</span>
                              <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">— button</span>
                            </div>
                            <div className="pt-1.5 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
                              💡 Use the <strong>Magic Wand</strong> for instant heading formats, product checklists, and warranty badges.
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Editable Area or Code View */}
                {isCodeView ? (
                  <textarea
                    value={form.fullDescription || ''}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, fullDescription: e.target.value }));
                    }}
                    className={`w-full p-4 font-mono text-xs leading-relaxed bg-slate-900 text-emerald-300 focus:outline-none resize-y ${
                      isFullscreen ? 'flex-1 min-h-[400px]' : 'min-h-[260px] rounded-b-2xl'
                    }`}
                    placeholder="<p>Enter raw HTML description here...</p>"
                    spellCheck={false}
                  />
                ) : (
                  <div className="relative flex-1 flex flex-col min-h-[220px]">
                    <div
                      ref={editorRef}
                      contentEditable
                      suppressContentEditableWarning={true}
                      onPaste={(e) => {
                        e.preventDefault();
                        const html = e.clipboardData?.getData('text/html');
                        const text = e.clipboardData?.getData('text/plain') || '';
                        if (html && html.trim()) {
                          document.execCommand('insertHTML', false, sanitizeProductRichHtml(html));
                        } else if (text) {
                          document.execCommand('insertText', false, text);
                        }
                        if (editorRef.current) {
                          setForm((prev) => ({ ...prev, fullDescription: editorRef.current?.innerHTML }));
                        }
                        checkActiveTable();
                      }}
                      onInput={() => {
                        if (editorRef.current) {
                          setForm((prev) => ({ ...prev, fullDescription: editorRef.current?.innerHTML }));
                        }
                        checkActiveTable();
                      }}
                      onClick={checkActiveTable}
                      onKeyUp={checkActiveTable}
                      onFocus={checkActiveTable}
                      className={`p-4 text-base text-slate-900 focus:outline-none bg-white overflow-auto ${
                        isFullscreen ? 'flex-1 min-h-[400px]' : 'min-h-[220px] resize-y rounded-b-2xl'
                      } ${PRODUCT_PROSE_CLASS}`}
                      style={!isFullscreen ? { resize: 'vertical' } : undefined}
                      data-placeholder="Describe your product in detail..."
                    />

                    {/* Active Table Minimal Floating Controls (Matching Reference Image) */}
                    {!isCodeView && activeTableInfo && (
                      <div className="table-controls-overlay absolute inset-0 pointer-events-none overflow-hidden z-20">
                        {(() => {
                          const editorH = editorRef.current?.clientHeight || 500;
                          const editorW = editorRef.current?.clientWidth || 600;

                          const cell = activeTableInfo.cellRect;
                          const table = activeTableInfo.tableRect;

                          const refTop = cell ? cell.top : table.top;
                          const refBottom = cell ? cell.top + cell.height : table.bottom;
                          const refLeft = cell ? cell.left : table.left;

                          const isPositionBelow = refBottom + 54 <= editorH;

                          const popupTop = isPositionBelow
                            ? Math.max(6, refBottom + 6)
                            : Math.max(6, refTop - 48);

                          const popupW = 276;
                          const popupLeft = Math.max(8, Math.min(refLeft, editorW - popupW - 8));
                          const arrowLeft = Math.max(12, Math.min(refLeft - popupLeft + 14, popupW - 24));

                          return (
                            <div
                              style={{
                                position: 'absolute',
                                top: `${popupTop}px`,
                                left: `${popupLeft}px`,
                              }}
                              className="pointer-events-auto z-30 flex items-center gap-1.5 p-1.5 bg-white border border-slate-300 rounded-xl shadow-xl shadow-slate-900/10 select-none animate-in fade-in duration-100"
                            >
                              {/* Pointer Arrow pointing to table cell */}
                              {isPositionBelow ? (
                                <div
                                  style={{ left: `${arrowLeft}px` }}
                                  className="absolute -top-[5px] w-2.5 h-2.5 bg-white border-t border-l border-slate-300 rotate-45 transform pointer-events-none"
                                />
                              ) : (
                                <div
                                  style={{ left: `${arrowLeft}px` }}
                                  className="absolute -bottom-[5px] w-2.5 h-2.5 bg-white border-b border-r border-slate-300 rotate-45 transform pointer-events-none"
                                />
                              )}

                              {/* 1. Insert Row Below */}
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={handleTableAddRowBelow}
                                className="w-8 h-8 rounded-lg border border-slate-300/80 bg-white hover:border-blue-500 hover:bg-blue-50/50 flex items-center justify-center text-slate-800 hover:text-blue-600 transition-colors cursor-pointer"
                                title="Insert row below"
                              >
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="3" y="5" width="18" height="7" rx="1" />
                                  <line x1="9" y1="5" x2="9" y2="12" />
                                  <line x1="15" y1="5" x2="15" y2="12" />
                                  <line x1="12" y1="15" x2="12" y2="21" />
                                  <polyline points="9 18 12 21 15 18" />
                                </svg>
                              </button>

                              {/* 2. Insert Row Above */}
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={handleTableAddRowAbove}
                                className="w-8 h-8 rounded-lg border border-slate-300/80 bg-white hover:border-blue-500 hover:bg-blue-50/50 flex items-center justify-center text-slate-800 hover:text-blue-600 transition-colors cursor-pointer"
                                title="Insert row above"
                              >
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <line x1="12" y1="9" x2="12" y2="3" />
                                  <polyline points="9 6 12 3 15 6" />
                                  <rect x="3" y="12" width="18" height="7" rx="1" />
                                  <line x1="9" y1="12" x2="9" y2="19" />
                                  <line x1="15" y1="12" x2="15" y2="19" />
                                </svg>
                              </button>

                              {/* 3. Insert Column Left */}
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={handleTableAddColLeft}
                                className="w-8 h-8 rounded-lg border border-slate-300/80 bg-white hover:border-blue-500 hover:bg-blue-50/50 flex items-center justify-center text-slate-800 hover:text-blue-600 transition-colors cursor-pointer"
                                title="Insert column left"
                              >
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <line x1="9" y1="12" x2="3" y2="12" />
                                  <polyline points="6 9 3 12 6 15" />
                                  <rect x="12" y="3" width="7" height="18" rx="1" />
                                  <line x1="12" y1="9" x2="19" y2="9" />
                                  <line x1="12" y1="15" x2="19" y2="15" />
                                </svg>
                              </button>

                              {/* 4. Insert Column Right */}
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={handleTableAddColRight}
                                className="w-8 h-8 rounded-lg border border-slate-300/80 bg-white hover:border-blue-500 hover:bg-blue-50/50 flex items-center justify-center text-slate-800 hover:text-blue-600 transition-colors cursor-pointer"
                                title="Insert column right"
                              >
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="5" y="3" width="7" height="18" rx="1" />
                                  <line x1="5" y1="9" x2="12" y2="9" />
                                  <line x1="5" y1="15" x2="12" y2="15" />
                                  <line x1="15" y1="12" x2="21" y2="12" />
                                  <polyline points="18 9 21 12 18 15" />
                                </svg>
                              </button>

                              {/* 5. Delete Row */}
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={handleTableDeleteRow}
                                className="w-8 h-8 rounded-lg border border-slate-300/80 bg-white hover:border-rose-400 hover:bg-rose-50 flex items-center justify-center text-slate-800 hover:text-rose-600 transition-colors cursor-pointer"
                                title="Delete row"
                              >
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <line x1="9.5" y1="4" x2="14.5" y2="9" />
                                  <line x1="14.5" y1="4" x2="9.5" y2="9" />
                                  <rect x="3" y="12" width="18" height="7" rx="1" />
                                  <line x1="9" y1="12" x2="9" y2="19" />
                                  <line x1="15" y1="12" x2="15" y2="19" />
                                </svg>
                              </button>

                              {/* 6. Delete Column */}
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={handleTableDeleteCol}
                                className="w-8 h-8 rounded-lg border border-slate-300/80 bg-white hover:border-rose-400 hover:bg-rose-50 flex items-center justify-center text-slate-800 hover:text-rose-600 transition-colors cursor-pointer"
                                title="Delete column"
                              >
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="4" y="3" width="7" height="18" rx="1" />
                                  <line x1="4" y1="9" x2="11" y2="9" />
                                  <line x1="4" y1="15" x2="11" y2="15" />
                                  <line x1="15.5" y1="9.5" x2="20.5" y2="14.5" />
                                  <line x1="20.5" y1="9.5" x2="15.5" y2="14.5" />
                                </svg>
                              </button>

                              {/* 7. Delete Entire Table */}
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={handleTableDelete}
                                className="w-8 h-8 rounded-lg border border-slate-300/80 bg-white hover:border-rose-400 hover:bg-rose-50 flex items-center justify-center text-slate-800 hover:text-rose-600 transition-colors cursor-pointer"
                                title="Delete table"
                              >
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M3 6h18" />
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                  <line x1="10" y1="11" x2="10" y2="17" />
                                  <line x1="14" y1="11" x2="14" y2="17" />
                                </svg>
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Preview Container */}
              <div
                className={`${descTab === 'preview' ? '' : 'hidden'} border border-slate-200 rounded-2xl p-5 min-h-[220px] bg-slate-50/50 resize-y overflow-auto`}
                style={{ resize: 'vertical' }}
              >
                {form.fullDescription || editorRef.current?.innerHTML ? (
                  renderRichDescription(form.fullDescription || editorRef.current?.innerHTML || '')
                ) : (
                  <p className="text-slate-400 text-xs italic">No description content to preview yet.</p>
                )}
              </div>

            {/* Features */}
            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                Features
              </label>
              <textarea
                value={featuresInput}
                onChange={(e) => setFeaturesInput(e.target.value)}
                rows={3}
                placeholder="100% Authentic Product&#10;Up to 36 Hours Battery Life&#10;7 Days Replacement Guarantee"
                className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-3 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all leading-relaxed"
              />
            </div>

            {/* Search Tags */}
            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                Search Tags
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="e.g. gadgets, lifestyle, best gifts, wireless"
                className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
              />
            </div>
          </div>

          {/* SECTION 4: MEDIA & VISUAL GALLERY */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none space-y-4 sm:space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-amber-500" />
                <h2 className="text-lg text-[18px] font-bold text-slate-900">Media & Visual Gallery</h2>
              </div>

              <div className="flex bg-slate-100 rounded-lg p-0.5 border border-slate-200 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setActiveMediaTab('images')}
                  className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                    activeMediaTab === 'images' ? 'bg-white text-slate-900' : 'text-slate-500'
                  }`}
                >
                  Images ({form.images?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMediaTab('video')}
                  className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                    activeMediaTab === 'video' ? 'bg-white text-slate-900' : 'text-slate-500'
                  }`}
                >
                  Video {form.videoUrl ? '✓' : ''}
                </button>
              </div>
            </div>

            {activeMediaTab === 'images' ? (
              <div className="space-y-4">
                {/* Upload Trigger Area (Click or Drag & Drop) */}
                <div
                  onClick={() => !isUploadingMedia && imageFileInputRef.current?.click()}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isUploadingMedia) setIsDraggingImages(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isUploadingMedia && !isDraggingImages) setIsDraggingImages(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingImages(false);
                  }}
                  onDrop={handleImageDrop}
                  className={`border-2 border-dashed rounded-2xl p-4 sm:p-6 text-center transition-all ${
                    isUploadingMedia
                      ? 'border-blue-400 bg-blue-50/40 cursor-wait shadow-sm'
                      : isDraggingImages
                      ? 'border-blue-500 bg-blue-50/60 scale-[1.01] cursor-copy'
                      : 'border-slate-200 hover:border-blue-500 bg-slate-50/70 hover:bg-blue-50/20 cursor-pointer group'
                  }`}
                >
                  {isUploadingMedia ? (
                    <div className="max-w-md mx-auto py-2 space-y-3 animate-in fade-in zoom-in-95 duration-200">
                      <div className="relative mx-auto w-12 h-12 flex items-center justify-center">
                        <div className="absolute inset-0 rounded-full border-3 border-blue-200 border-t-blue-600 animate-spin" />
                        <UploadCloud className="w-6 h-6 text-blue-600 animate-pulse" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-800">
                          {uploadProgressText || 'Uploading images to Cloud CDN...'}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 font-medium">
                          Processing & optimizing images for high-speed cloud delivery
                        </p>
                      </div>
                      {/* Animated Smooth Progress Bar */}
                      <div className="w-full bg-blue-100 rounded-full h-2.5 overflow-hidden shadow-inner p-0.5">
                        <div
                          className="bg-linear-to-r from-blue-600 to-indigo-600 h-full rounded-full transition-all duration-300 ease-out shadow-xs"
                          style={{
                            width: `${uploadProgressPercent > 0 ? uploadProgressPercent : 35}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      <UploadCloud className="w-10 h-10 text-slate-400 group-hover:text-blue-600 mx-auto mb-2 transition-colors" />
                      <p className="text-sm text-[14px] font-semibold text-slate-800">
                        Click to browse or drop images here
                      </p>
                      <p className="text-xs text-[13px] text-slate-500 mt-1 font-normal">
                        PNG, JPG, WebP • First image is cover
                      </p>
                    </>
                  )}
                </div>

                {/* Direct Image URL input */}
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddImageUrl();
                      }
                    }}
                    placeholder="Or paste external image link (https://...)..."
                    className="flex-1 bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={handleAddImageUrl}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium text-xs sm:text-sm rounded-xl cursor-pointer transition-colors"
                  >
                    Add URL
                  </button>
                </div>

                {/* Images Preview Grid (Existing + Live Uploading Cards) */}
                {((form.images && form.images.length > 0) || pendingUploads.length > 0) && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 pt-2">
                    {/* 1. Existing uploaded images */}
                    {form.images?.map((img, idx) => (
                      <div
                        key={`img-${idx}`}
                        className="group relative aspect-square bg-slate-100 rounded-2xl overflow-hidden border border-slate-200 shadow-2xs"
                      >
                        <img
                          src={img}
                          alt={`Product media ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />

                        {/* Badges */}
                        {idx === 0 ? (
                          <span className="absolute top-1.5 left-1.5 bg-blue-600 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded shadow-xs">
                            Cover
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetMainImage(idx)}
                            className="opacity-0 group-hover:opacity-100 absolute top-1.5 left-1.5 bg-white/90 hover:bg-white text-slate-800 text-[10px] font-semibold px-1.5 py-0.5 rounded transition-opacity cursor-pointer"
                          >
                            Set Cover
                          </button>
                        )}

                        {/* Delete Button */}
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          className="opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 p-1 bg-rose-600 text-white rounded-lg hover:bg-rose-700 transition-opacity cursor-pointer"
                          title="Delete image"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}

                    {/* 2. PENDING UPLOADING CARDS (With live thumbnail preview & smooth loader) */}
                    {pendingUploads.map((pending) => (
                      <div
                        key={pending.id}
                        className="relative aspect-square bg-slate-900 rounded-2xl overflow-hidden border-2 border-dashed border-blue-400 shadow-md animate-in fade-in zoom-in-95 duration-200"
                      >
                        {/* Live crisp preview thumbnail without blur */}
                        <img
                          src={pending.url}
                          alt={pending.name}
                          className="w-full h-full object-cover"
                        />

                        {/* Dark glass backdrop with spinning loader */}
                        <div className="absolute inset-0 bg-slate-950/40 flex flex-col items-center justify-center p-2 text-center text-white">
                          <div className="relative w-8 h-8 flex items-center justify-center mb-1.5">
                            <Loader2 className="w-7 h-7 text-white animate-spin drop-shadow-md" />
                          </div>
                          <span className="text-[10px] font-bold tracking-wider drop-shadow-md bg-blue-600/90 text-white px-2 py-0.5 rounded-full shadow-xs">
                            Uploading...
                          </span>
                        </div>

                        {/* Bottom animated shimmer bar */}
                        <div className="absolute bottom-0 inset-x-0 h-1.5 bg-blue-950/80 overflow-hidden">
                          <div className="h-full bg-blue-400 animate-pulse w-full" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                      Upload Video File (MP4, up to 50MB)
                    </label>
                    <button
                      type="button"
                      disabled={isUploadingMedia}
                      onClick={() => videoFileInputRef.current?.click()}
                      className="w-full py-2.5 px-4 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-700 flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
                    >
                      {isUploadingVideo ? (
                        <>
                          <Loader2 className="w-4 h-4 text-purple-600 animate-spin" />
                          <span>Uploading Video to CDN...</span>
                        </>
                      ) : (
                        <>
                          <Video className="w-4 h-4 text-purple-600" />
                          <span>Choose Video File</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div>
                    <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                      Or Embed YouTube / Web Video Link
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={videoUrlInput}
                        onChange={(e) => setVideoUrlInput(e.target.value)}
                        placeholder="https://youtu.be/... or https://domain.com/video.mp4"
                        className="flex-1 bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                      />
                      <button
                        type="button"
                        onClick={handleAddVideoUrl}
                        className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium text-xs sm:text-sm rounded-xl cursor-pointer"
                      >
                        Set
                      </button>
                    </div>
                  </div>
                </div>

                {/* Video Uploading Active Animation Card */}
                {isUploadingVideo && (
                  <div className="rounded-2xl border-2 border-dashed border-purple-300 bg-purple-50/50 p-6 text-center space-y-3 animate-in fade-in zoom-in-95 duration-200 max-w-lg mx-auto">
                    <div className="relative mx-auto w-12 h-12 flex items-center justify-center">
                      <div className="absolute inset-0 rounded-full border-3 border-purple-200 border-t-purple-600 animate-spin" />
                      <Video className="w-6 h-6 text-purple-600 animate-pulse" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        {uploadProgressText || 'Uploading video to Cloud CDN...'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 font-medium">
                        Processing video file and verifying streaming format (please wait)
                      </p>
                    </div>
                    <div className="w-full max-w-xs mx-auto bg-purple-100 rounded-full h-2.5 overflow-hidden shadow-inner p-0.5">
                      <div
                        className="bg-linear-to-r from-purple-600 to-indigo-600 h-full rounded-full transition-all duration-300"
                        style={{ width: `${uploadProgressPercent > 0 ? uploadProgressPercent : 60}%` }}
                      />
                    </div>
                  </div>
                )}

                {form.videoUrl && !isUploadingVideo && (
                  <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 aspect-video max-w-lg mx-auto relative group">
                    <ProductVideoPlayer url={form.videoUrl} title={form.name || 'Product Video'} />
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, videoUrl: '' })}
                      className="absolute top-2 right-2 p-1.5 bg-rose-600 text-white rounded-lg hover:bg-rose-700 cursor-pointer"
                      title="Remove Video"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* SECTION 5: PRICING & INVENTORY */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none space-y-4 sm:space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-emerald-600" />
                <h2 className="text-lg text-[18px] font-bold text-slate-900">Pricing & Inventory</h2>
              </div>
              {calculatedDiscount > 0 && (
                <span className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                  -{calculatedDiscount}% Discount Applied
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Sale / Offer Price (৳) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-xs font-bold text-slate-400">৳</span>
                  <input
                    type="number"
                    min={0}
                    value={form.salePrice === 0 ? '' : form.salePrice || ''}
                    onChange={(e) => setForm({ ...form, salePrice: Number(e.target.value) })}
                    placeholder="990"
                    className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-8 pr-3.5 py-2 text-sm text-[14px] font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Regular / Strike Price (৳)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-xs font-bold text-slate-400">৳</span>
                  <input
                    type="number"
                    min={0}
                    value={form.regularPrice === 0 ? '' : form.regularPrice || ''}
                    onChange={(e) => setForm({ ...form, regularPrice: Number(e.target.value) })}
                    placeholder="1450"
                    className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-8 pr-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Cost Per Item (৳) (Optional)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-xs font-bold text-slate-400">৳</span>
                  <input
                    type="number"
                    min={0}
                    value={form.costPrice === 0 ? '' : form.costPrice || ''}
                    onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })}
                    placeholder="650"
                    className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-8 pr-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm text-[14px] font-medium text-slate-700">SKU Code</label>
                  <button
                    type="button"
                    onClick={() => {
                      isSkuManuallyEditedRef.current = false;
                      setForm((prev) => ({
                        ...prev,
                        sku: generateSKUCode(prev.category, prev.name, products),
                      }));
                    }}
                    className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    Auto Generate
                  </button>
                </div>
                <input
                  type="text"
                  value={form.sku || ''}
                  onChange={(e) => {
                    isSkuManuallyEditedRef.current = true;
                    setForm({ ...form, sku: e.target.value.toUpperCase() });
                  }}
                  placeholder="UD-PROD-001"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Stock Quantity (Units)
                </label>
                {(() => {
                  const variantStocksActive =
                    variants.some((v) => v && v.name?.trim() && v.stockQuantity !== undefined && String(v.stockQuantity) !== '');
                  const variantStockTotal = variants
                    .filter((v) => v && v.name?.trim())
                    .reduce((sum, v) => sum + (Number(v.stockQuantity) || 0), 0);
                  return (
                    <>
                      <input
                        type="number"
                        min={0}
                        value={
                          variantStocksActive
                            ? variantStockTotal
                            : form.stockQuantity === undefined || form.stockQuantity === null || (form.stockQuantity as any) === ''
                            ? ''
                            : form.stockQuantity
                        }
                        disabled={variantStocksActive || !canEditStock}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            stockQuantity: e.target.value === '' ? ('' as any) : Math.max(0, Number(e.target.value)),
                          })
                        }
                        placeholder="50"
                        className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all disabled:bg-slate-50 disabled:text-slate-600"
                      />
                      {!canEditStock ? (
                        <p className="text-[11px] text-amber-600 font-medium mt-1">
                          Stock editing requires Stock Management permission.
                        </p>
                      ) : variantStocksActive && (
                        <p className="text-[11px] text-blue-600 font-medium mt-1">
                          Auto-summed from variant stocks ({variantStockTotal} units)
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Low Stock Alert Level
                </label>
                <input
                  type="number"
                  min={0}
                  value={
                    form.lowStockThreshold === undefined || form.lowStockThreshold === null || (form.lowStockThreshold as any) === ''
                      ? ''
                      : form.lowStockThreshold
                  }
                  onChange={(e) =>
                    setForm({
                      ...form,
                      lowStockThreshold: e.target.value === '' ? ('' as any) : Math.max(0, Number(e.target.value)),
                    })
                  }
                  placeholder="5"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>
            </div>
          </div>

          {/* SECTION 6: VARIANTS & OPTIONS */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none space-y-4 sm:space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-purple-600" />
                <h2 className="text-lg text-[18px] font-bold text-slate-900">
                  Product Variants & Options
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoGenerateVariants}
                  className="text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-3 py-1.5 rounded-xl transition-colors cursor-pointer flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Auto-Generate
                </button>
                <button
                  type="button"
                  onClick={handleAddVariant}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-1.5 rounded-xl transition-colors cursor-pointer flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Variant
                </button>
              </div>
            </div>

            {/* Quick Generator Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 bg-slate-50/70 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80">
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Colors
                </label>
                <input
                  type="text"
                  value={colorsInput}
                  onChange={(e) => setColorsInput(e.target.value)}
                  placeholder="e.g. Matte Black, Pearl White, Navy Blue"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
                {catalogAttributes
                  .filter((attr) => attr.isActive !== false && attr.type === 'color' && Array.isArray(attr.values) && attr.values.length > 0)
                  .map((attr) => {
                    const selectedSet = new Set(
                      colorsInput.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
                    );
                    return (
                      <div key={attr.id} className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-400 mr-0.5">{attr.name}:</span>
                        {attr.values.map((val) => {
                          const label = (val.label || val.value || '').trim();
                          if (!label) return null;
                          const isSelected = selectedSet.has(label.toLowerCase());
                          return (
                            <button
                              key={val.id || label}
                              type="button"
                              onClick={() => setColorsInput((prev) => toggleQuickOptionValue(prev, label))}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors ${
                                isSelected
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                              }`}
                            >
                              {val.colorCode && (
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: val.colorCode }}
                                />
                              )}
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Sizes
                </label>
                <input
                  type="text"
                  value={sizesInput}
                  onChange={(e) => setSizesInput(e.target.value)}
                  placeholder="e.g. S, M, L, XL or 64GB, 128GB"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
                {catalogAttributes
                  .filter((attr) => attr.isActive !== false && attr.type !== 'color' && Array.isArray(attr.values) && attr.values.length > 0)
                  .map((attr) => {
                    const selectedSet = new Set(
                      sizesInput.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
                    );
                    return (
                      <div key={attr.id} className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-400 mr-0.5">{attr.name}:</span>
                        {attr.values.map((val) => {
                          const label = (val.label || val.value || '').trim();
                          if (!label) return null;
                          const isSelected = selectedSet.has(label.toLowerCase());
                          return (
                            <button
                              key={val.id || label}
                              type="button"
                              onClick={() => setSizesInput((prev) => toggleQuickOptionValue(prev, label))}
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors ${
                                isSelected
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Variants List */}
            {variants.length > 0 ? (
              <div className="space-y-3">
                {variants.map((v, idx) => (
                  <div
                    key={v.id}
                    className="p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 bg-white hover:border-slate-300 transition-all space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      {/* Variant Thumbnail */}
                      <div className="relative group shrink-0">
                        <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center">
                          {v.image ? (
                            <img src={v.image} alt={v.name} className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-slate-400" />
                          )}
                        </div>

                        {/* Picker Trigger */}
                        <button
                          type="button"
                          onClick={() =>
                            setActiveVariantPickerId(activeVariantPickerId === v.id ? null : v.id)
                          }
                          className="absolute inset-0 bg-slate-950/40 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center text-[10px] font-semibold rounded-xl transition-opacity cursor-pointer"
                        >
                          Change
                        </button>
                      </div>

                      {/* Variant Name */}
                      <div className="flex-1 min-w-0">
                        <input
                          type="text"
                          value={v.name}
                          onChange={(e) => handleUpdateVariant(v.id, 'name', e.target.value)}
                          placeholder="Variant title (e.g. Midnight Black / 128GB)"
                          className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                        />
                      </div>

                      {/* Duplicate & Delete Buttons */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDuplicateVariant(v)}
                          className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                          title="Duplicate variant"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveVariant(v.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                          title="Delete variant"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Variant Image Selector Dropdown Drawer */}
                    {activeVariantPickerId === v.id && (
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                        <span className="text-[11px] font-bold text-slate-600 block">
                          Select Image for this Variant:
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          {form.images && form.images.length > 0 ? (
                            form.images.map((imgUrl, imgIdx) => (
                              <button
                                key={imgIdx}
                                type="button"
                                onClick={() => {
                                  handleUpdateVariant(v.id, 'image', imgUrl);
                                  setActiveVariantPickerId(null);
                                }}
                                className={`w-10 h-10 rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                                  v.image === imgUrl ? 'border-blue-600 ring-2 ring-blue-200' : 'border-slate-200 opacity-70 hover:opacity-100'
                                }`}
                              >
                                <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                              </button>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400">No product images in gallery yet</span>
                          )}

                          <label className="text-[11px] font-semibold text-blue-600 bg-white border border-blue-200 hover:bg-blue-50 px-2.5 py-1.5 rounded-lg cursor-pointer flex items-center gap-1">
                            <UploadCloud className="w-3.5 h-3.5" /> Upload File
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleVariantFileUpload(e, v.id)}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    )}

                    {/* Variant Numerical Inputs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                      <div>
                        <label className="block text-xs text-[12px] font-medium text-slate-600 mb-1">
                          Variant Sale Price (৳)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={v.price ?? ''}
                          onChange={(e) =>
                            handleUpdateVariant(
                              v.id,
                              'price',
                              e.target.value === '' ? undefined : Number(e.target.value)
                            )
                          }
                          placeholder={form.salePrice ? `৳${form.salePrice}` : '0'}
                          className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3 py-1.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-[12px] font-medium text-slate-600 mb-1">
                          Regular Price (৳)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={v.regularPrice ?? ''}
                          onChange={(e) =>
                            handleUpdateVariant(
                              v.id,
                              'regularPrice',
                              e.target.value === '' ? undefined : Number(e.target.value)
                            )
                          }
                          placeholder={form.regularPrice ? `৳${form.regularPrice}` : '0'}
                          className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3 py-1.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-[12px] font-medium text-slate-600 mb-1">
                          Variant SKU
                        </label>
                        <input
                          type="text"
                          value={v.sku || ''}
                          onChange={(e) => handleUpdateVariant(v.id, 'sku', e.target.value.toUpperCase())}
                          placeholder="UD-VAR-001"
                          className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3 py-1.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-[12px] font-medium text-slate-600 mb-1">
                          Variant Stock Units
                        </label>
                        <input
                          type="number"
                          min={0}
                          disabled={!canEditStock}
                          value={v.stockQuantity ?? ''}
                          onChange={(e) =>
                            handleUpdateVariant(
                              v.id,
                              'stockQuantity',
                              e.target.value === '' ? undefined : Number(e.target.value)
                            )
                          }
                          placeholder={form.stockQuantity ? `${form.stockQuantity}` : '0'}
                          className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3 py-1.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all disabled:bg-slate-50 disabled:text-slate-500"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-6 text-center">
                <Layers className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
                <p className="text-xs font-bold text-slate-700">This product has no variants yet.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Enter colors or sizes above to auto-generate, or click &quot;Add Variant&quot; to create manually.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: SIDEBAR METRICS & ATTRIBUTES (1 COL) */}
        <div className="lg:col-span-1 space-y-6">
          {/* CARD 1: PUBLISH & STATUS */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-none space-y-4">
            <h3 className="text-lg text-[18px] font-bold text-slate-900 pb-2 border-b border-slate-100">
              Publish & Visibility
            </h3>

            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                Product Status
              </label>
              <div className="relative">
                <select
                  value={form.productStatus || 'active'}
                  onChange={(e) => setForm({ ...form, productStatus: e.target.value as any })}
                  className="w-full appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-[14px] font-medium text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all cursor-pointer h-[42px]"
                >
                  <option value="active">🟢 Active (Visible in Store)</option>
                  <option value="draft">🟡 Draft (Hidden from Store)</option>
                  <option value="archived">⚪ Archived</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* CARD 2: SEARCH ENGINE OPTIMIZATION (SEO) — MOVED TO SIDEBAR */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-none space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-blue-600" />
                <h3 className="text-lg text-[18px] font-bold text-slate-900">Search Engine (SEO)</h3>
              </div>
            </div>

            {/* LIVE GOOGLE SERP PREVIEW BOX (COMPACT FOR SIDEBAR) */}
            <div className="bg-[#f8f9fa] border border-[#dadce0] rounded-2xl p-4 space-y-1.5 shadow-2xs text-left">
              <div className="flex items-center gap-2 text-xs text-[#202124]">
                <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  U
                </div>
                <div className="flex flex-col leading-none min-w-0">
                  <span className="text-xs font-semibold text-[#202124]">UniqDrop</span>
                  <span className="text-[11px] text-[#4d5156] truncate">
                    uniqdrop.shop/product/{customSlug || 'product-slug'}
                  </span>
                </div>
              </div>

              <h4 className="text-[#1a0dab] hover:underline cursor-pointer text-sm sm:text-base font-medium leading-snug pt-0.5 line-clamp-2">
                {seoTitle || (form.name ? `${form.name} – Buy Online in Bangladesh | UniqDrop` : 'Product Name – Buy Online in Bangladesh | UniqDrop')}
              </h4>

              <p className="text-xs text-[#4d5156] leading-relaxed line-clamp-2">
                {seoDescription ||
                  stripHtmlToText(form.shortDescription || '') ||
                  (form.name
                    ? `Buy ${form.name} at best price in Bangladesh with cash on delivery, warranty and authentic quality from UniqDrop.`
                    : 'Discover authentic gadgets, smart electronics and lifestyle essentials in Bangladesh at UniqDrop.')}
              </p>

              <div className="flex items-center gap-2 pt-1 text-xs text-[#70757a] font-medium flex-wrap border-t border-slate-200/60 mt-1">
                <span className="text-[#e37400] font-bold">★ 5.0</span>
                <span>•</span>
                <span className="text-emerald-700 font-bold">
                  ৳{(Number(form.salePrice) || 0).toLocaleString()}
                </span>
                <span>•</span>
                <span>In stock</span>
              </div>
            </div>

            {/* SEO Inputs */}
            <div className="space-y-4 pt-1">
              {/* Meta Title */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm text-[14px] font-medium text-slate-700">
                    SEO Meta Title
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoGenerateSeoTitle}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Auto Generate
                  </button>
                </div>
                <input
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder="e.g. Premium Wireless Earbuds – UniqDrop"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>

              {/* Meta Description */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm text-[14px] font-medium text-slate-700">
                    SEO Meta Description
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoGenerateSeoDesc}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Auto Generate
                  </button>
                </div>
                <textarea
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  rows={3}
                  placeholder="Summarize product features and benefits for search snippets..."
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-3 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all leading-relaxed"
                />
              </div>

              {/* URL Handle / Slug */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm text-[14px] font-medium text-slate-700">
                    URL Slug
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (form.name) {
                        setCustomSlug(slugify(form.name));
                        setIsSlugLocked(false);
                        showToast('Reset slug from product name', 'info');
                      }
                    }}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Auto-generate
                  </button>
                </div>
                <div className="flex items-center bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all">
                  <span className="text-sm text-[14px] font-medium text-slate-400 select-none">
                    /product/
                  </span>
                  <input
                    type="text"
                    value={customSlug}
                    onChange={(e) => {
                      setCustomSlug(sanitizeSlugInput(e.target.value));
                      setIsSlugLocked(true);
                    }}
                    onBlur={() => {
                      if (customSlug.trim()) {
                        setCustomSlug(slugify(customSlug));
                      }
                    }}
                    placeholder="slug"
                    className="flex-1 bg-transparent border-0 text-sm text-[14px] font-medium text-slate-900 focus:outline-none ml-1 placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* Focus Keywords */}
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  SEO Keywords & Tags
                </label>
                <input
                  type="text"
                  value={seoKeywordsInput}
                  onChange={(e) => setSeoKeywordsInput(e.target.value)}
                  placeholder="e.g. earbuds, audio, bangladesh"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>
            </div>
          </div>

          {/* CARD 3: PROMOTIONS & BADGES */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-none space-y-3.5">
            <h3 className="text-lg text-[18px] font-bold text-slate-900 pb-2 border-b border-slate-100">
              Badges & Promotions
            </h3>

            {/* Flash Sale Toggle */}
            <label className="flex items-center justify-between p-3 rounded-2xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50/80 transition-all cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 shadow-2xs">
                  <Zap className="w-4.5 h-4.5 fill-current" />
                </div>
                <div>
                  <span className="text-sm text-[14px] font-semibold text-slate-800 block">Flash Sale</span>
                  <span className="text-xs text-[12px] font-normal text-slate-500 block mt-0.5">Highlight in Flash Deal row</span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(form.isFlashSale)}
                onChange={(e) => setForm({ ...form, isFlashSale: e.target.checked })}
                className="w-4.5 h-4.5 accent-amber-500 rounded cursor-pointer"
              />
            </label>

            {/* Trending Toggle */}
            <label className="flex items-center justify-between p-3 rounded-2xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50/80 transition-all cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 shadow-2xs">
                  <Flame className="w-4.5 h-4.5 fill-current" />
                </div>
                <div>
                  <span className="text-sm text-[14px] font-semibold text-slate-800 block">Trending Item</span>
                  <span className="text-xs text-[12px] font-normal text-slate-500 block mt-0.5">Show in hot trending sections</span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(form.isTrending)}
                onChange={(e) => setForm({ ...form, isTrending: e.target.checked })}
                className="w-4.5 h-4.5 accent-rose-600 rounded cursor-pointer"
              />
            </label>

            {/* Best Seller Toggle */}
            <label className="flex items-center justify-between p-3 rounded-2xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50/80 transition-all cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 shadow-2xs">
                  <Award className="w-4.5 h-4.5" />
                </div>
                <div>
                  <span className="text-sm text-[14px] font-semibold text-slate-800 block">Best Seller</span>
                  <span className="text-xs text-[12px] font-normal text-slate-500 block mt-0.5">Awarded as top-selling item</span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(form.isBestSeller)}
                onChange={(e) => setForm({ ...form, isBestSeller: e.target.checked })}
                className="w-4.5 h-4.5 accent-emerald-600 rounded cursor-pointer"
              />
            </label>

            {/* Featured Toggle */}
            <label className="flex items-center justify-between p-3 rounded-2xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50/80 transition-all cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 shadow-2xs">
                  <Sparkles className="w-4.5 h-4.5" />
                </div>
                <div>
                  <span className="text-sm text-[14px] font-semibold text-slate-800 block">Featured on Home</span>
                  <span className="text-xs text-[12px] font-normal text-slate-500 block mt-0.5">Pin to homepage feature carousel</span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(form.isFeatured)}
                onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                className="w-4.5 h-4.5 accent-indigo-600 rounded cursor-pointer"
              />
            </label>
          </div>

          {/* CARD 4: SHIPPING & DELIVERY */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-none space-y-3.5">
            <h3 className="text-lg text-[18px] font-bold text-slate-900 pb-2 border-b border-slate-100">
              Shipping & Delivery
            </h3>

            {/* Free Delivery Toggle */}
            <label className="flex items-start gap-2.5 p-3 rounded-2xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50/80 transition-all cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.isFreeDelivery)}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setForm({
                    ...form,
                    isFreeDelivery: checked,
                    isFreeShipping: checked,
                    ...(checked ? { requireAdvanceDelivery: false } : {}),
                  });
                }}
                className="w-4.5 h-4.5 accent-emerald-600 rounded mt-0.5 cursor-pointer"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <Truck className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                  <span className="text-sm text-[14px] font-semibold text-slate-800 block">
                    Free Delivery
                  </span>
                  {form.isFreeDelivery && (
                    <span className="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-1.5 py-0.5 rounded-md border border-emerald-200">
                      FREE
                    </span>
                  )}
                </div>
                <span className="text-xs text-[12px] font-normal text-slate-500 leading-snug block mt-0.5">
                  Offer 100% free shipping to customers for this product.
                </span>
              </div>
            </label>

            {/* Require Advance Delivery Charge */}
            <label className="flex items-start gap-2.5 p-3 rounded-2xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50/80 transition-all cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.requireAdvanceDelivery)}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setForm({
                    ...form,
                    requireAdvanceDelivery: checked,
                    ...(checked ? { isFreeDelivery: false, isFreeShipping: false } : {}),
                  });
                }}
                className="w-4.5 h-4.5 accent-amber-500 rounded mt-0.5 cursor-pointer"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4.5 h-4.5 text-amber-600 shrink-0" />
                  <span className="text-sm text-[14px] font-semibold text-slate-800 block">
                    Require Advance Delivery Charge
                  </span>
                </div>
                <span className="text-xs text-[12px] font-normal text-slate-500 leading-snug block mt-0.5">
                  Customers must pay delivery fee in advance before order confirmation.
                </span>
              </div>
            </label>

            {form.requireAdvanceDelivery && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Advance Amount (৳):
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    value={form.advanceDeliveryAmount ?? 120}
                    onChange={(e) =>
                      setForm({ ...form, advanceDeliveryAmount: Number(e.target.value) })
                    }
                    className="flex-1 bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3 py-1.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                  />
                  <div className="flex gap-1">
                    {[120, 150, 200].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setForm({ ...form, advanceDeliveryAmount: amt })}
                        className={`text-xs text-[12px] font-medium px-2.5 py-1 rounded-xl border cursor-pointer ${
                          form.advanceDeliveryAmount === amt
                            ? 'bg-amber-500 text-slate-950 border-amber-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        ৳{amt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* CARD 5: COMPLETENESS CHECKLIST */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-none space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-lg text-[18px] font-bold text-slate-900">Setup Quality</h3>
              <span className="text-sm text-[14px] font-bold text-blue-600">{completeness}%</span>
            </div>

            <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 rounded-full ${
                  completeness >= 80 ? 'bg-emerald-500' : completeness >= 50 ? 'bg-amber-500' : 'bg-blue-600'
                }`}
                style={{ width: `${completeness}%` }}
              />
            </div>

            <ul className="text-sm text-[14px] space-y-2 pt-1 font-medium text-slate-700">
              <li className="flex items-center gap-2.5">
                {form.name && form.category ? (
                  <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 shrink-0" />
                ) : (
                  <span className="w-4.5 h-4.5 rounded-full border border-slate-300 inline-block shrink-0" />
                )}
                <span>Product Name & Category</span>
              </li>
              <li className="flex items-center gap-2.5">
                {form.salePrice ? (
                  <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 shrink-0" />
                ) : (
                  <span className="w-4.5 h-4.5 rounded-full border border-slate-300 inline-block shrink-0" />
                )}
                <span>Sale Pricing Defined</span>
              </li>
              <li className="flex items-center gap-2.5">
                {form.images && form.images.length > 0 ? (
                  <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 shrink-0" />
                ) : (
                  <span className="w-4.5 h-4.5 rounded-full border border-slate-300 inline-block shrink-0" />
                )}
                <span>Product Images Added</span>
              </li>
              <li className="flex items-center gap-2.5">
                {form.fullDescription || editorRef.current?.innerHTML ? (
                  <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 shrink-0" />
                ) : (
                  <span className="w-4.5 h-4.5 rounded-full border border-slate-300 inline-block shrink-0" />
                )}
                <span>Rich Detailed Description</span>
              </li>
              <li className="flex items-center gap-2.5">
                {seoTitle && seoDescription ? (
                  <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 shrink-0" />
                ) : (
                  <span className="w-4.5 h-4.5 rounded-full border border-slate-300 inline-block shrink-0" />
                )}
                <span>Google SEO Snippet Configured</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <AdminConfirmDialog
        isOpen={confirmReplaceVariantsOpen}
        onClose={() => setConfirmReplaceVariantsOpen(false)}
        onConfirm={runAutoGenerateVariants}
        title="Replace Existing Variants"
        message={`This will replace your ${variants.length} existing variant${variants.length === 1 ? '' : 's'} with auto-generated combinations from your selected colors and sizes. Continue?`}
        confirmText="Replace Variants"
        variant="warning"
      />
    </div>
  );
};

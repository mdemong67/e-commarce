import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useShop } from '../../context/ShopContext';
import { AdminDashboard } from './AdminDashboard';
import { ProductManager } from './ProductManager';
import { ProductFormPage } from './ProductFormPage';
import { OrderManager } from './OrderManager';
import { CustomerManager } from './CustomerManager';
import { CategoryManager } from './CategoryManager';
import { InventoryManager } from './InventoryManager';
import { CouponManager } from './CouponManager';
import { BannerManager } from './BannerManager';
import { ReviewImageManager } from './ReviewImageManager';
import { SettingsManager } from './SettingsManager';
import { AdminLoginModal } from './AdminLoginModal';
import { StaffManager } from './StaffManager';
import { CourierManager } from './CourierManager';
import { PaymentsManager } from './PaymentsManager';
import { MarketingManager } from './MarketingManager';
import { TrackingPixelsManager } from './TrackingPixelsManager';
import { ContentManager } from './ContentManager';
import { AboutUsManager } from './AboutUsManager';
import { ReportsManager } from './ReportsManager';
import { SystemManager } from './SystemManager';
import { AttributeManager } from './AttributeManager';
import { ShippingZonesManager } from './ShippingZonesManager';
import { BrandManager } from './BrandManager';
import { AdminProfileManager } from './AdminProfileManager';
import { ContactMessagesManager } from './ContactMessagesManager';
import { AbandonedCartsManager } from './AbandonedCartsManager';
import { ExpenseManager } from './ExpenseManager';
import { AdminProfile, AdminNotification } from '../../types';
import { getApiUrl } from '../../utils/api';
import { getCustomerOrders, getCustomerTotalSpent } from '../../utils/customerStats';
import { isProductOutOfStock } from '../../utils/productStock';
import { AccessDenied403 } from './common/AccessDenied403';
import {
  canAccessSubTab,
  getSubTabPermission,
  getFirstPermittedSubTab,
  RBAC_MODULES,
} from '../../utils/rbac';

import {
  LayoutDashboard,
  ShoppingBag,
  ShoppingCart,
  Receipt,
  Package,
  Shapes,
  AlertTriangle,
  Users,
  Tag,
  Star,
  Truck,
  MapPin,
  CreditCard,
  Bell,
  Target,
  FileText,
  UserCheck,
  BarChart3,
  Settings as SettingsIcon,
  HardDrive,
  ShieldAlert,
  LogOut,
  Menu,
  X,
  Search,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  User,
  Mail,
  CheckCheck,
  Image as ImageIcon,
} from 'lucide-react';
import { AdminBadge } from './common/AdminBadge';

export const validSubTabs = [
  'dashboard',
  'orders',
  'order-detail',
  'abandoned-carts',
  'abandoned',
  'expenses',
  'expense',
  'add-expense',
  'catalog',
  'products',
  'add-product',
  'categories',
  'brands',
  'attributes',
  'shipping-zones',
  'inventory',
  'stock',
  'customers',
  'messages',
  'inbox',
  'coupons',
  'reviews',
  'product-reviews',
  'homepage-reviews',
  'courier',
  'courier-steadfast',
  'courier-pathao',
  'courier-carrybee',
  'courier-redx',
  'payments',
  'payment-cod',
  'payment-bkash',
  'payment-nagad',
  'payment-rocket',
  'payment-sslcommerz',
  'marketing',
  'tracking',
  'content',
  'banners',
  'about-us',
  'staff',
  'reports',
  'analytics',
  'settings',
  'fraud-guard',
  'system',
  'guide',
  'profile',
] as const;

export type AdminSubTab = (typeof validSubTabs)[number];

export interface ParsedAdminRoute {
  subTab: AdminSubTab;
  action?: string;
}

export const parseAdminRoute = (pathname: string, search = ''): ParsedAdminRoute => {
  const path = (pathname || '').toLowerCase();
  const cleanPath = path.replace(/\/+$/, '');

  let querySection = '';
  try {
    const params = new URLSearchParams(search);
    querySection = (params.get('section') || params.get('subtab') || params.get('view') || '').toLowerCase();
  } catch { }

  let section = '';
  let subSection = '';
  let action = '';

  if (cleanPath.startsWith('/uniqdrop-admin')) {
    const after = cleanPath.slice('/uniqdrop-admin'.length).replace(/^\/+/, '');
    const segments = after ? after.split('/') : [];
    if (segments[0]) section = segments[0];
    if (segments[1]) subSection = segments[1];
    if (segments[2]) action = segments[2];
  }

  if (!section && querySection) {
    section = querySection;
  }

  if (!section || section === 'admin') {
    return { subTab: 'dashboard' };
  }

  // Nested Catalog routes
  if (section === 'catalog') {
    if (subSection === 'categories' || subSection === 'category') {
      return { subTab: 'categories', action };
    }
    if (subSection === 'brands' || subSection === 'brand') {
      return { subTab: 'brands', action };
    }
    if (subSection === 'attributes' || subSection === 'attribute') {
      return { subTab: 'attributes', action };
    }
    if (subSection === 'shipping-zones' || subSection === 'shipping' || subSection === 'shippingzones') {
      return { subTab: 'shipping-zones', action };
    }
    if (subSection === 'inventory' || subSection === 'stock') {
      return { subTab: 'inventory', action };
    }
    if (subSection === 'create' || subSection === 'add' || subSection === 'new') {
      return { subTab: 'add-product', action: 'create' };
    }
    if (subSection === 'products' || subSection === 'product' || subSection === 'all') {
      return { subTab: 'products', action };
    }
    return { subTab: 'products', action: subSection || action };
  }

  if (section === 'products' || section === 'product') {
    if (subSection === 'create' || subSection === 'add' || subSection === 'new') {
      return { subTab: 'add-product', action: 'create' };
    }
    return { subTab: 'products', action: subSection || action };
  }
  if (section === 'categories' || section === 'category') {
    return { subTab: 'categories', action: subSection || action };
  }
  if (section === 'brands' || section === 'brand') {
    return { subTab: 'brands', action: subSection || action };
  }
  if (section === 'attributes' || section === 'attribute') {
    return { subTab: 'attributes', action: subSection || action };
  }
  if (section === 'shipping-zones' || section === 'shipping') {
    return { subTab: 'shipping-zones', action: subSection || action };
  }
  if (section === 'stock' || section === 'inventory') {
    return { subTab: 'inventory', action: subSection || action };
  }

  if (section === 'orders') {
    return { subTab: 'orders', action: subSection };
  }
  if (section === 'abandoned-carts' || section === 'abandoned' || section === 'abandoned-checkouts') {
    return { subTab: 'abandoned-carts', action: subSection };
  }
  if (section === 'expenses' || section === 'expense' || section === 'expense-tracking') {
    if (subSection === 'add' || subSection === 'new') {
      return { subTab: 'add-expense', action: 'add' };
    }
    return { subTab: 'expenses', action: subSection };
  }
  if (section === 'add-expense') {
    return { subTab: 'add-expense', action: 'add' };
  }

  if (section === 'reviews') {
    if (subSection === 'product' || subSection === 'product-reviews') {
      return { subTab: 'product-reviews', action };
    }
    if (subSection === 'homepage' || subSection === 'homepage-reviews' || subSection === 'images' || subSection === 'storefront') {
      return { subTab: 'homepage-reviews', action };
    }
    return { subTab: 'product-reviews', action: subSection };
  }
  if (section === 'product-reviews') {
    return { subTab: 'product-reviews', action: subSection };
  }
  if (section === 'homepage-reviews') {
    return { subTab: 'homepage-reviews', action: subSection };
  }

  if (section === 'analytics') {
    return { subTab: 'analytics', action: subSection };
  }
  if (section === 'content' || section === 'pages') {
    if (subSection === 'banners' || subSection === 'banner' || subSection === 'sliders') {
      return { subTab: 'banners', action };
    }
    if (subSection === 'about-us' || subSection === 'about') {
      return { subTab: 'about-us', action };
    }
    if (subSection === 'pages' || subSection === 'policies' || subSection === 'policy' || subSection === 'legal') {
      return { subTab: 'content', action };
    }
    return { subTab: 'content', action: subSection || action };
  }
  if (section === 'storefront' && (subSection === 'banners' || subSection === 'banner' || subSection === 'sliders')) {
    return { subTab: 'banners', action };
  }
  if (section === 'banners') {
    return { subTab: 'banners', action: subSection };
  }
  if (section === 'about-us' || section === 'about') {
    return { subTab: 'about-us', action: subSection };
  }
  if (section === 'guide') {
    return { subTab: 'guide', action: subSection };
  }
  if (section === 'inbox' || section === 'messages' || section === 'contact-messages' || section === 'inquiries') {
    return { subTab: 'messages', action: subSection };
  }

  if (section === 'courier') {
    if (subSection === 'pathao') return { subTab: 'courier-pathao', action };
    if (subSection === 'carrybee') return { subTab: 'courier-carrybee', action };
    if (subSection === 'redx') return { subTab: 'courier-redx', action };
    if (subSection === 'steadfast') return { subTab: 'courier-steadfast', action };
    return { subTab: 'courier-steadfast', action: subSection || action };
  }
  if (section === 'courier-steadfast') return { subTab: 'courier-steadfast', action: subSection };
  if (section === 'courier-pathao') return { subTab: 'courier-pathao', action: subSection };
  if (section === 'courier-carrybee') return { subTab: 'courier-carrybee', action: subSection };
  if (section === 'courier-redx') return { subTab: 'courier-redx', action: subSection };

  if (section === 'payments' || section === 'payment') {
    if (subSection === 'bkash') return { subTab: 'payment-bkash', action };
    if (subSection === 'nagad') return { subTab: 'payment-nagad', action };
    if (subSection === 'rocket') return { subTab: 'payment-rocket', action };
    if (subSection === 'sslcommerz' || subSection === 'ssl') return { subTab: 'payment-sslcommerz', action };
    return { subTab: 'payment-cod', action: subSection || action };
  }
  if (section === 'payment-cod') return { subTab: 'payment-cod', action: subSection };
  if (section === 'payment-bkash') return { subTab: 'payment-bkash', action: subSection };
  if (section === 'payment-nagad') return { subTab: 'payment-nagad', action: subSection };
  if (section === 'payment-rocket') return { subTab: 'payment-rocket', action: subSection };
  if (section === 'payment-sslcommerz') return { subTab: 'payment-sslcommerz', action: subSection };

  if (section === 'marketing' || section === 'notifications') {
    return { subTab: 'marketing', action: subSection };
  }

  if (section === 'tracking' || section === 'pixels' || section === 'tracking-pixels') {
    return { subTab: 'tracking', action: subSection };
  }

  if (section === 'fraud-guard' || section === 'fake-order-guard' || section === 'fraud') {
    return { subTab: 'settings', action: 'fraud-guard' };
  }

  if (section === 'welcome-popup' || section === 'popup' || section === 'welcome') {
    return { subTab: 'settings', action: 'welcome-popup' };
  }

  if (section === 'settings') {
    return { subTab: 'settings', action: subSection || '' };
  }

  if ((validSubTabs as readonly string[]).includes(section)) {
    return { subTab: section as AdminSubTab, action: subSection };
  }

  return { subTab: 'dashboard' };
};

export const normalizeSubTab = (tab: AdminSubTab | string): AdminSubTab => {
  if (tab === 'inbox' || tab === 'contact-messages' || tab === 'inquiries') return 'messages';
  if (tab === 'stock') return 'inventory';
  if (tab === 'expense') return 'expenses';
  if (tab === 'abandoned' || (tab as string) === 'abandoned-checkouts') return 'abandoned-carts';
  if (tab === 'product') return 'products';
  if (tab === 'category') return 'categories';
  if (tab === 'brand') return 'brands';
  if (tab === 'attribute') return 'attributes';
  if (tab === 'courier') return 'courier-steadfast';
  if (tab === 'payments') return 'payment-cod';
  return tab as AdminSubTab;
};

export const formatAdminPath = (tab: AdminSubTab): string => {
  if (tab === 'catalog' || tab === 'products') return '/uniqdrop-admin/products';
  if (tab === 'add-product') return '/uniqdrop-admin/products/create';
  if (tab === 'categories' || (tab as string) === 'category') return '/uniqdrop-admin/categories';
  if (tab === 'brands') return '/uniqdrop-admin/brands';
  if (tab === 'attributes') return '/uniqdrop-admin/attributes';
  if (tab === 'shipping-zones' || (tab as string) === 'shipping') return '/uniqdrop-admin/shipping-zones';
  if (tab === 'reviews' || tab === 'product-reviews') return '/uniqdrop-admin/reviews/product';
  if (tab === 'homepage-reviews') return '/uniqdrop-admin/reviews/homepage';
  if (tab === 'orders') return '/uniqdrop-admin/orders';
  if (tab === 'abandoned-carts' || (tab as string) === 'abandoned') return '/uniqdrop-admin/abandoned-carts';
  if (tab === 'expenses' || (tab as string) === 'expense') return '/uniqdrop-admin/expenses';
  if ((tab as string) === 'add-expense') return '/uniqdrop-admin/expenses/add';
  if (tab === 'inventory' || (tab as string) === 'stock') return '/uniqdrop-admin/inventory';
  if (tab === 'messages' || (tab as string) === 'inbox') return '/uniqdrop-admin/inbox';
  if (tab === 'analytics') return '/uniqdrop-admin/analytics';
  if (tab === 'courier' || tab === 'courier-steadfast') return '/uniqdrop-admin/courier/steadfast';
  if (tab === 'courier-pathao') return '/uniqdrop-admin/courier/pathao';
  if (tab === 'courier-carrybee') return '/uniqdrop-admin/courier/carrybee';
  if (tab === 'courier-redx') return '/uniqdrop-admin/courier/redx';
  if (tab === 'payments' || tab === 'payment-cod') return '/uniqdrop-admin/payments/cod';
  if (tab === 'payment-bkash') return '/uniqdrop-admin/payments/bkash';
  if (tab === 'payment-nagad') return '/uniqdrop-admin/payments/nagad';
  if (tab === 'payment-rocket') return '/uniqdrop-admin/payments/rocket';
  if (tab === 'payment-sslcommerz') return '/uniqdrop-admin/payments/sslcommerz';
  if (tab === 'banners') return '/uniqdrop-admin/banners';
  if (tab === 'about-us') return '/uniqdrop-admin/content/about-us';
  if (tab === 'content') return '/uniqdrop-admin/content/pages/replacement-policy';
  if (tab === 'marketing') return '/uniqdrop-admin/marketing/smtp-server';
  if (tab === 'tracking') return '/uniqdrop-admin/tracking/facebook';
  if (tab === 'guide') return '/uniqdrop-admin/guide';
  if (tab === 'fraud-guard') return '/uniqdrop-admin/settings/fraud-guard';
  if (tab === 'settings') {
    const saved = typeof window !== 'undefined'
      ? sessionStorage.getItem('uniqdrop_settings_active_tab')
      : null;
    return saved && saved !== 'general' ? `/uniqdrop-admin/settings/${saved}` : '/uniqdrop-admin/settings';
  }
  return `/uniqdrop-admin/${tab}`;
};


export const getAdminFeatureTitle = (subTab: AdminSubTab, orderId?: string): string => {
  if (orderId && (subTab === 'orders' || subTab === 'order-detail')) {
    const cleanId = orderId.startsWith('#') ? orderId : `#${orderId}`;
    return `Order ${cleanId}`;
  }

  switch (subTab) {
    case 'dashboard':
      return 'Dashboard';
    case 'orders':
      return 'Orders';
    case 'order-detail':
      return 'Order Details';
    case 'abandoned-carts':
    case 'abandoned':
      return 'Abandoned Carts';
    case 'expenses':
    case 'expense':
      return 'Expenses';
    case 'add-expense':
      return 'Add Expense';
    case 'catalog':
      return 'Product Catalog';
    case 'products':
      return 'All Products';
    case 'add-product':
      return 'Add Product';
    case 'categories':
      return 'Categories';
    case 'brands':
      return 'Brands';
    case 'attributes':
      return 'Attributes';
    case 'shipping-zones':
      return 'Shipping Zones';
    case 'inventory':
    case 'stock':
      return 'Inventory';
    case 'customers':
      return 'Customers';
    case 'messages':
    case 'inbox':
      return 'Contact Messages';
    case 'coupons':
      return 'Coupons';
    case 'reviews':
      return 'Reviews';
    case 'product-reviews':
      return 'Product Reviews';
    case 'homepage-reviews':
      return 'Homepage Reviews';
    case 'courier':
      return 'Courier Integration';
    case 'courier-steadfast':
      return 'Steadfast Courier';
    case 'courier-pathao':
      return 'Pathao Courier';
    case 'courier-carrybee':
      return 'Carrybee Courier';
    case 'courier-redx':
      return 'RedX Courier';
    case 'payments':
      return 'Payment Methods';
    case 'payment-cod':
      return 'Cash on Delivery';
    case 'payment-bkash':
      return 'bKash Gateway';
    case 'payment-nagad':
      return 'Nagad Gateway';
    case 'payment-rocket':
      return 'Rocket Gateway';
    case 'payment-sslcommerz':
      return 'SSLCommerz Gateway';
    case 'marketing':
      return 'Marketing';
    case 'tracking':
      return 'Tracking Pixels';
    case 'banners':
      return 'Banners & Sliders';
    case 'about-us':
      return 'About Us';
    case 'content':
      return 'Content & Legal';
    case 'staff':
      return 'Staff Management';
    case 'reports':
    case 'analytics':
      return 'Reports & Analytics';
    case 'settings':
      return 'Settings';
    case 'fraud-guard':
      return 'Fake Order Guard';
    case 'system':
    case 'guide':
      return 'System & Logs';
    case 'profile':
      return 'Admin Profile';
    default:
      return 'Admin Panel';
  }
};

export const AdminLayout: React.FC = () => {
  const {
    isAdminLoggedIn,
    adminUser,
    setAdminUser,
    can,
    logoutAdmin,
    setActiveTab,
    showToast,
    settings,
    orders,
    products,
    customers,
    user,
    reviews,
    unreadMessagesCount,
    abandonedCheckouts,
  } = useShop();
  const [logoError, setLogoError] = useState(false);
  const [isExiting, setIsExiting] = useState<'return' | 'logout' | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const pendingReviewsCount = useMemo(
    () => (reviews || []).filter((r) => !r.isDeleted && r.status === 'Pending').length,
    [reviews]
  );

  const initialRoute = useMemo(() => {
    return parseAdminRoute(
      typeof window !== 'undefined' ? window.location.pathname : '',
      typeof window !== 'undefined' ? window.location.search : ''
    );
  }, []);

  const [activeAdminSubTab, setActiveAdminSubTabState] = useState<AdminSubTab>(normalizeSubTab(initialRoute.subTab));
  const [ordersViewNonce, setOrdersViewNonce] = useState(0);
  const [orderInitialStatus, setOrderInitialStatus] = useState<string>('All');
  const [orderInitialId, setOrderInitialId] = useState<string | undefined>(() => {
    const parsed = initialRoute;
    if (
      parsed.subTab === 'orders' &&
      parsed.action &&
      !['all', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'].includes(parsed.action.toLowerCase())
    ) {
      return parsed.action;
    }
    return undefined;
  });
  const [selectedNotificationMessageId, setSelectedNotificationMessageId] = useState<string | null>(null);
  const [selectedNotificationReviewId, setSelectedNotificationReviewId] = useState<string | null>(null);

  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    if (
      initialRoute.subTab === 'reviews' ||
      initialRoute.subTab === 'product-reviews' ||
      initialRoute.subTab === 'homepage-reviews'
    ) {
      init.reviews = true;
    }
    if (
      initialRoute.subTab === 'catalog' ||
      initialRoute.subTab === 'products' ||
      initialRoute.subTab === 'add-product' ||
      initialRoute.subTab === 'brands' ||
      initialRoute.subTab === 'attributes'
    ) {
      init.catalog = true;
    }
    if (
      initialRoute.subTab === 'content' ||
      initialRoute.subTab === 'about-us'
    ) {
      init.content = true;
    }
    return init;
  });

  const toggleMenu = (menuId: string) => {
    setExpandedMenus((prev) => ({
      ...prev,
      [menuId]: !prev[menuId],
    }));
  };

  // Omnibar Search & Notifications State
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);
  const mobileNotifContainerRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  // Mandatory password change modal state (for invited / reset staff)
  const [forcePassCurrent, setForcePassCurrent] = useState('');
  const [forcePassNew, setForcePassNew] = useState('');
  const [forcePassConfirm, setForcePassConfirm] = useState('');
  const [isUpdatingForcePass, setIsUpdatingForcePass] = useState(false);

  const handleMandatoryPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forcePassCurrent || !forcePassNew) {
      showToast('Please enter your temporary password and a new password.', 'error');
      return;
    }
    if (forcePassNew.length < 8) {
      showToast('New password must be at least 8 characters long.', 'error');
      return;
    }
    if (forcePassNew !== forcePassConfirm) {
      showToast('New password and confirmation do not match.', 'error');
      return;
    }
    setIsUpdatingForcePass(true);
    try {
      const res = await fetch(getApiUrl('/api/admin/change-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: forcePassCurrent, newPassword: forcePassNew }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        if (data.token) {
          try {
            sessionStorage.setItem('uniqdrop_admin_token', data.token);
          } catch { }
        }
        setAdminUser((prev) => {
          if (!prev) return prev;
          const updated = { ...prev, mustChangePassword: false };
          try {
            sessionStorage.setItem('uniqdrop_admin_user', JSON.stringify(updated));
            localStorage.removeItem('uniqdrop_admin_user');
          } catch { }
          return updated;
        });
        setForcePassCurrent('');
        setForcePassNew('');
        setForcePassConfirm('');
        showToast('Password updated! You now have access to your workspace.', 'success');
      } else {
        showToast(data.error || 'Failed to update password.', 'error');
      }
    } catch {
      showToast('Server error updating password.', 'error');
    } finally {
      setIsUpdatingForcePass(false);
    }
  };

  // Synchronize live profile, permissions & session status with server (every 30s)
  useEffect(() => {
    let isMounted = true;
    const fetchProfile = async () => {
      try {
        const res = await fetch(getApiUrl('/api/admin/profile'));
        if (res.ok) {
          const data = await res.json();
          if (isMounted && data) {
            setAdminUser((prev) => {
              const merged = {
                ...(prev || {}),
                ...data,
              };
              try {
                localStorage.removeItem('uniqdrop_admin_user');
                sessionStorage.setItem('uniqdrop_admin_user', JSON.stringify(merged));
              } catch { }
              return merged;
            });
          }
        }
      } catch { }
    };
    if (isAdminLoggedIn) {
      fetchProfile();
      const heartbeat = setInterval(fetchProfile, 30000);
      return () => {
        isMounted = false;
        clearInterval(heartbeat);
      };
    }
    return () => {
      isMounted = false;
    };
  }, [isAdminLoggedIn]);

  // Global search matchers (RBAC-filtered: only search modules the staff member can view)
  const matchedOrders = useMemo(() => {
    if (!can('orders', 'view') || !globalSearchQuery.trim() || !orders) return [];
    const q = globalSearchQuery.trim().toLowerCase();
    return orders
      .filter((o) => {
        if (o.isDeleted) return false;
        return (
          o.id.toLowerCase().includes(q) ||
          (o.shippingAddress?.fullName || '').toLowerCase().includes(q) ||
          (o.shippingAddress?.phone || '').includes(q)
        );
      })
      .slice(0, 4);
  }, [globalSearchQuery, orders, can]);

  const matchedProducts = useMemo(() => {
    if (!can('products', 'view') || !globalSearchQuery.trim() || !products) return [];
    const q = globalSearchQuery.trim().toLowerCase();
    return products
      .filter((p) => {
        if (p.isDeleted) return false;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 4);
  }, [globalSearchQuery, products, can]);

  const matchedCustomers = useMemo(() => {
    if (!can('customers', 'view') || !globalSearchQuery.trim() || !customers) return [];
    const q = globalSearchQuery.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (c.isDeleted) return false;
        return (
          c.name.toLowerCase().includes(q) ||
          (c.phone || '').includes(q) ||
          (c.email || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 4);
  }, [globalSearchQuery, customers, can]);

  const totalSearchResults = matchedOrders.length + matchedProducts.length + matchedCustomers.length;

  // Notification Counts (read strictly from in-memory orders; never read PII from localStorage) (ORD-12)
  const pendingOrders = useMemo(() => {
    return (orders || []).filter((o) => o.orderStatus === 'Pending' && !o.isDeleted);
  }, [orders]);

  const lowStockProducts = useMemo(() => {
    return (products || []).filter(
      (p) =>
        !p.isDeleted &&
        p.trackStock !== false &&
        !p.allowBackorder &&
        (isProductOutOfStock(p) || Number(p.stockQuantity) <= (p.lowStockThreshold || 5))
    );
  }, [products]);

  const pendingAbandonedCartsCount = useMemo(() => {
    return (abandonedCheckouts || []).filter(
      (ab) => ab.status !== 'Converted' && ab.status !== 'Dismissed'
    ).length;
  }, [abandonedCheckouts]);

  // DB-Backed Admin Notifications State with permanent client-side cache
  const [adminNotifications, setAdminNotifications] = useState<AdminNotification[]>(() => {
    try {
      const cached = localStorage.getItem('uniqdrop_admin_notifications_cache');
      if (cached) return JSON.parse(cached);
    } catch { }
    return [];
  });

  const fetchAdminNotifications = async () => {
    try {
      const res = await fetch(getApiUrl('/api/admin/notifications'));
      if (res.ok) {
        const data = await res.json();
        const incoming =
          data && Array.isArray(data.notifications)
            ? data.notifications
            : Array.isArray(data)
              ? data
              : null;

        if (incoming) {
          let readIds: Set<string> = new Set();
          let allReadTime = 0;
          try {
            const stored = JSON.parse(localStorage.getItem('uniqdrop_read_notif_ids') || '[]');
            readIds = new Set(stored);
            allReadTime = parseInt(localStorage.getItem('uniqdrop_all_read_timestamp') || '0', 10);
          } catch { }

          const sanitized = incoming.map((n: AdminNotification) => {
            const notifTime = new Date(n.time || 0).getTime();
            const isLocallyRead = readIds.has(n.id) || (allReadTime > 0 && notifTime <= allReadTime);
            return {
              ...n,
              isRead: n.isRead || isLocallyRead,
            };
          });

          setAdminNotifications(sanitized);
          try {
            localStorage.setItem('uniqdrop_admin_notifications_cache', JSON.stringify(sanitized));
          } catch { }
        }
      }
    } catch (err) {
      console.error('Failed to fetch admin notifications:', err);
    }
  };

  useEffect(() => {
    if (isAdminLoggedIn) {
      fetchAdminNotifications();
      const interval = setInterval(fetchAdminNotifications, 20000);
      return () => clearInterval(interval);
    }
  }, [isAdminLoggedIn]);

  const unreadNotificationsCount = useMemo(() => {
    return adminNotifications.filter((n) => !n.isRead).length;
  }, [adminNotifications]);

  // Click outside listener for search & notifications
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(e.target as Node) &&
        (!mobileNotifContainerRef.current || !mobileNotifContainerRef.current.contains(e.target as Node))
      ) {
        setIsNotificationsOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const setActiveAdminSubTab = (tab: AdminSubTab, replace = false, orderId?: string) => {
    setGlobalSearchQuery('');
    setIsSearchOpen(false);
    const normalized = normalizeSubTab(tab);
    setActiveAdminSubTabState(normalized);
    if (orderId) {
      setOrderInitialId(orderId);
    } else {
      setOrderInitialId(undefined);
    }
    if (normalized === 'orders') {
      setOrdersViewNonce((v) => v + 1);
    }
    if (normalized === 'reviews' || normalized === 'product-reviews' || normalized === 'homepage-reviews') {
      setExpandedMenus((prev) => ({ ...prev, reviews: true }));
    }
    if (['catalog', 'products', 'add-product', 'brands', 'attributes'].includes(normalized)) {
      setExpandedMenus((prev) => ({ ...prev, catalog: true }));
    }
    if (['content', 'about-us'].includes(normalized)) {
      setExpandedMenus((prev) => ({ ...prev, content: true }));
    }

    try {
      localStorage.setItem('uniqdrop_admin_subtab', normalized);
      const newPath = normalized === 'orders' && orderId
        ? `/uniqdrop-admin/orders/${encodeURIComponent(orderId)}`
        : formatAdminPath(normalized);
      const url = new URL(window.location.href);
      url.pathname = newPath;
      url.search = '';

      if (normalized !== 'marketing') {
        sessionStorage.removeItem('uniqdrop_marketing_active_tab');
      } else {
        sessionStorage.removeItem('uniqdrop_marketing_active_tab');
        window.dispatchEvent(new CustomEvent('marketing-subtab-reset'));
      }

      if (normalized !== 'tracking') {
        sessionStorage.removeItem('uniqdrop_tracking_active_tab');
      } else {
        sessionStorage.removeItem('uniqdrop_tracking_active_tab');
        window.dispatchEvent(new CustomEvent('tracking-subtab-reset'));
      }

      if (normalized !== 'content') {
        sessionStorage.removeItem('uniqdrop_content_active_tab');
      } else {
        sessionStorage.removeItem('uniqdrop_content_active_tab');
        window.dispatchEvent(new CustomEvent('content-subtab-reset'));
      }

      if (replace || window.location.pathname.toLowerCase() === newPath.toLowerCase()) {
        window.history.replaceState({ adminTab: normalized, orderId }, '', url.toString());
      } else {
        window.history.pushState({ adminTab: normalized, orderId }, '', url.toString());
      }
    } catch {
      // ignore
    }
  };

  const handleNotificationItemClick = async (notif: AdminNotification) => {
    if (!notif.isRead) {
      setAdminNotifications((prev) => {
        const updated = prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n));
        try {
          localStorage.setItem('uniqdrop_admin_notifications_cache', JSON.stringify(updated));
        } catch { }
        return updated;
      });
      try {
        const existing = JSON.parse(localStorage.getItem('uniqdrop_read_notif_ids') || '[]');
        if (!existing.includes(notif.id)) {
          existing.push(notif.id);
          localStorage.setItem('uniqdrop_read_notif_ids', JSON.stringify(existing));
        }
      } catch { }
      try {
        await fetch(getApiUrl(`/api/admin/notifications/${encodeURIComponent(notif.id)}/read`), {
          method: 'PATCH',
        });
      } catch (err) {
        console.error('Failed to mark notification read:', err);
      }
    }
    setIsNotificationsOpen(false);

    // 1. Order Notifications (navigate directly into specific Order ID Detail Page)
    const isOrderNotif =
      notif.type === 'order' ||
      notif.id.startsWith('notif-order-') ||
      notif.title.toLowerCase().includes('order') ||
      notif.link?.includes('/orders');

    if (isOrderNotif) {
      let resolvedOrderId = notif.targetId;
      if (!resolvedOrderId && notif.link) {
        const match = notif.link.match(/\/orders\/([^/?#]+)/i);
        if (
          match &&
          !['all', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'].includes(
            match[1].toLowerCase()
          )
        ) {
          resolvedOrderId = match[1];
        }
      }
      if (!resolvedOrderId && notif.title) {
        const match = notif.title.match(/#([a-zA-Z0-9_-]+)/);
        if (match) resolvedOrderId = match[1];
      }
      if (!resolvedOrderId && notif.id) {
        const match = notif.id.replace(/^notif-order-/, '').replace(/-\d{10,}$/, '');
        if (match && match !== notif.id) resolvedOrderId = match;
      }

      const cleanOrderId = resolvedOrderId?.trim().replace(/^#/, '');
      if (cleanOrderId) {
        setOrderInitialId(cleanOrderId);
        setActiveAdminSubTab('orders', false, cleanOrderId);
        return;
      }
      setActiveAdminSubTab('orders');
      return;
    }

    // 2. Customer Message / Inquiry Notifications
    if (
      notif.type === 'message' ||
      notif.link?.includes('/inbox') ||
      notif.link?.includes('/messages') ||
      notif.title.toLowerCase().includes('inquiry') ||
      notif.id.startsWith('notif-msg-')
    ) {
      let msgId = notif.targetId;
      if (!msgId && notif.id.startsWith('notif-msg-')) {
        msgId = notif.id.replace(/^notif-msg-/, '').replace(/-\d{10,}$/, '');
      }
      if (msgId) {
        setSelectedNotificationMessageId(msgId);
      }
      setActiveAdminSubTab('messages');
      return;
    }

    // 3. Review Notifications
    if (
      notif.type === 'review' ||
      notif.title.toLowerCase().includes('review') ||
      notif.id.startsWith('notif-rev-') ||
      notif.link?.includes('/reviews')
    ) {
      const revId =
        notif.targetId ||
        (notif.id.startsWith('notif-rev-')
          ? notif.id.replace(/^notif-rev-/, '').replace(/-\d{10,}$/, '')
          : null);
      if (revId) {
        setSelectedNotificationReviewId(revId);
      }
      setActiveAdminSubTab('product-reviews');
      return;
    }

    // 4. Stock Notifications
    if (
      notif.type === 'stock' ||
      notif.title.toLowerCase().includes('stock') ||
      notif.link?.includes('/inventory') ||
      notif.id.startsWith('notif-stock-')
    ) {
      setActiveAdminSubTab('inventory');
      return;
    }

    // 5. Explicit Link Handlers
    if (notif.link) {
      const parsed = parseAdminRoute(notif.link);
      if (parsed.subTab) {
        setActiveAdminSubTab(normalizeSubTab(parsed.subTab));
        return;
      }
      const target = notif.link.replace(/^\/uniqdrop-admin\/?/, '').split('/')[0];
      if (target && (validSubTabs as readonly string[]).includes(target)) {
        setActiveAdminSubTab(normalizeSubTab(target as AdminSubTab));
        return;
      }
    }
  };

  const handleMarkAllNotificationsAsRead = async () => {
    const updated = adminNotifications.map((n) => ({ ...n, isRead: true }));
    setAdminNotifications(updated);
    try {
      const readIds = adminNotifications.map((n) => n.id);
      const existing = JSON.parse(localStorage.getItem('uniqdrop_read_notif_ids') || '[]');
      const combined = Array.from(new Set([...existing, ...readIds]));
      localStorage.setItem('uniqdrop_read_notif_ids', JSON.stringify(combined));
      localStorage.setItem('uniqdrop_all_read_timestamp', Date.now().toString());
      localStorage.setItem('uniqdrop_admin_notifications_cache', JSON.stringify(updated));
    } catch { }
    try {
      await fetch(getApiUrl('/api/admin/notifications/mark-all-read'), {
        method: 'POST',
      });
    } catch (err) {
      console.error('Failed to mark all notifications read:', err);
    }
  };

  const handleDeleteNotification = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setAdminNotifications((prev) => {
      const updated = prev.filter((n) => n.id !== id);
      try {
        localStorage.setItem('uniqdrop_admin_notifications_cache', JSON.stringify(updated));
      } catch { }
      return updated;
    });
    try {
      await fetch(getApiUrl(`/api/admin/notifications/${encodeURIComponent(id)}`), {
        method: 'DELETE',
      });
    } catch (err) {
      console.error('Failed to delete notification:', err);
    }
  };

  const formatTimeAgo = (dateStr: string) => {
    try {
      const diff = Math.max(0, Date.now() - new Date(dateStr).getTime());
      const seconds = Math.floor(diff / 1000);
      const minutes = Math.floor(seconds / 60);
      const hours = Math.floor(minutes / 60);
      const days = Math.floor(hours / 24);

      if (minutes < 1) return 'Just now';
      if (minutes === 1) return '1 minute ago';
      if (minutes < 60) return `${minutes} minutes ago`;
      if (hours === 1) return '1 hour ago';
      if (hours < 24) return `${hours} hours ago`;
      if (days === 1) return '1 day ago';
      return `${days} days ago`;
    } catch {
      return 'Recent';
    }
  };

  // Whenever admin logs in (fresh login or re-auth), navigate to first permitted workspace tab (usually dashboard)
  const prevIsAdminLoggedInRef = useRef(isAdminLoggedIn);
  useEffect(() => {
    if (!prevIsAdminLoggedInRef.current && isAdminLoggedIn) {
      let landingTab: AdminSubTab = 'dashboard';
      try {
        const storedUser = sessionStorage.getItem('uniqdrop_admin_user');
        const parsedUser = storedUser ? JSON.parse(storedUser) : adminUser;
        landingTab = getFirstPermittedSubTab(parsedUser) as AdminSubTab;
      } catch { }
      setActiveAdminSubTabState(landingTab);
      try {
        localStorage.setItem('uniqdrop_admin_subtab', landingTab);
        sessionStorage.setItem('uniqdrop_admin_subtab', landingTab);
        const targetPath = formatAdminPath(landingTab);
        const url = new URL(window.location.href);
        url.pathname = targetPath;
        url.search = '';
        localStorage.removeItem('uniqdrop_notifications_active_tab');
        window.history.replaceState({ adminTab: landingTab }, '', url.toString());
      } catch { }
    }
    prevIsAdminLoggedInRef.current = isAdminLoggedIn;
  }, [isAdminLoggedIn]);

  // Normalize URL on mount if bare /uniqdrop-admin, /uniqdrop-admin/courier, or legacy /uniqdrop-admin/catalog/*
  useEffect(() => {
    try {
      const currentPath = window.location.pathname.toLowerCase().replace(/\/+$/, '');
      if (
        isAdminLoggedIn &&
        (currentPath === '/uniqdrop-admin' ||
          currentPath === '' ||
          currentPath === '/uniqdrop-admin/courier' ||
          currentPath === '/uniqdrop-admin/catalog' ||
          currentPath === '/uniqdrop-admin/catalog/products' ||
          currentPath === '/uniqdrop-admin/catalog/brands' ||
          currentPath === '/uniqdrop-admin/catalog/attributes')
      ) {
        const targetPath = formatAdminPath(activeAdminSubTab);
        window.history.replaceState({ adminTab: activeAdminSubTab }, '', targetPath);
      }
    } catch { }
  }, [isAdminLoggedIn, activeAdminSubTab]);

  // Listen to browser Back/Forward (popstate)
  useEffect(() => {
    const handlePopState = () => {
      try {
        const route = parseAdminRoute(window.location.pathname, window.location.search);
        setActiveAdminSubTabState(route.subTab);
        if (route.subTab === 'orders') {
          if (
            route.action &&
            !['all', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'].includes(route.action.toLowerCase())
          ) {
            setOrderInitialId(route.action);
          } else {
            setOrderInitialId(undefined);
            if (route.action) {
              setOrderInitialStatus(route.action);
            }
          }
          setOrdersViewNonce((v) => v + 1);
        }
      } catch { }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    return () => {
      try {
        localStorage.removeItem('uniqdrop_admin_subtab');
        sessionStorage.removeItem('uniqdrop_admin_subtab');
        sessionStorage.removeItem('uniqdrop_marketing_active_tab');
        sessionStorage.removeItem('uniqdrop_tracking_active_tab');
        localStorage.removeItem('uniqdrop_notifications_active_tab');
      } catch {
        // ignore
      }
    };
  }, []);

  const handleReturnToStorefront = () => {
    setIsExiting('return');
    setTimeout(() => {
      try {
        localStorage.removeItem('uniqdrop_admin_subtab');
        sessionStorage.removeItem('uniqdrop_admin_subtab');
        sessionStorage.removeItem('uniqdrop_marketing_active_tab');
        sessionStorage.removeItem('uniqdrop_tracking_active_tab');
        localStorage.removeItem('uniqdrop_notifications_active_tab');
      } catch {
        // ignore
      }
      setActiveAdminSubTabState('dashboard');
      setActiveTab('home');
      setIsExiting(null);
    }, 380);
  };

  const handleAdminSignOut = () => {
    setIsExiting('logout');
    setTimeout(() => {
      setActiveAdminSubTabState('dashboard');
      try {
        localStorage.removeItem('uniqdrop_admin_subtab');
        sessionStorage.removeItem('uniqdrop_admin_subtab');
        sessionStorage.removeItem('uniqdrop_marketing_active_tab');
        sessionStorage.removeItem('uniqdrop_tracking_active_tab');
        localStorage.removeItem('uniqdrop_notifications_active_tab');
      } catch { }
      logoutAdmin();
      setIsExiting(null);
    }, 380);
  };

  // Lock background scroll when mobile sidebar drawer is open
  useEffect(() => {
    if (mobileSidebarOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileSidebarOpen]);

  // Ensure page is scrolled to top on mount, tab changes, or when admin logs in
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [isAdminLoggedIn, activeAdminSubTab, orderInitialId]);
  // Dynamically synchronize document.title based on active feature
  useEffect(() => {
    const store = settings?.storeName || 'UniqDrop';
    if (!isAdminLoggedIn) {
      document.title = `Admin Login — ${store}`;
      return;
    }
    const featureTitle = getAdminFeatureTitle(activeAdminSubTab, orderInitialId);
    document.title = `${featureTitle} — ${store}`;
  }, [isAdminLoggedIn, activeAdminSubTab, orderInitialId, settings?.storeName]);


  // 16 Standard Modules ordered exactly as defined in ADMIN_SPEC.md Section 2
  interface NavSubItem {
    id: AdminSubTab;
    label: string;
    badge?: number;
    badgeVariant?: 'amber' | 'rose';
  }

  interface NavItemConfig {
    id: AdminSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    aliases?: string[];
    badge?: number;
    badgeVariant?: 'amber' | 'rose';
    color?: {
      lightBg: string;
    };
    hasSubmenu?: boolean;
    subItems?: NavSubItem[];
  }

  interface NavSection {
    title?: string;
    items: NavItemConfig[];
  }

  const navSections: NavSection[] = [
    {
      title: 'MAIN MENU',
      items: [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: LayoutDashboard,
        },
        {
          id: 'reports',
          label: 'Reports & Analytics',
          icon: BarChart3,
          aliases: ['analytics'],
        },
      ],
    },
    {
      title: 'ORDERS & SALES',
      items: [
        {
          id: 'orders',
          label: 'Orders',
          icon: ShoppingBag,
          badge: pendingOrders.length > 0 ? pendingOrders.length : undefined,
          badgeVariant: 'rose',
        },
        {
          id: 'abandoned-carts',
          label: 'Abandoned Carts',
          icon: ShoppingCart,
          aliases: ['abandoned', 'abandoned-checkouts'],
          badge: pendingAbandonedCartsCount > 0 ? pendingAbandonedCartsCount : undefined,
          badgeVariant: 'rose',
        },
        {
          id: 'expenses',
          label: 'Expenses',
          icon: Receipt,
          aliases: ['expense', 'expense-tracking', 'add-expense'],
        },
      ],
    },
    {
      title: 'STOREFRONT',
      items: [
        {
          id: 'banners',
          label: 'Banners & Sliders',
          icon: ImageIcon,
          aliases: ['banner', 'sliders'],
        },
        {
          id: 'customers',
          label: 'Customers',
          icon: Users,
        },
        {
          id: 'messages',
          label: 'Inbox',
          icon: Mail,
          aliases: ['inbox', 'contact-messages', 'inquiries'],
          badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
          badgeVariant: 'rose',
        },
        {
          id: 'reviews',
          label: 'Reviews',
          icon: Star,
          aliases: ['product-reviews', 'homepage-reviews'],
          hasSubmenu: true,
          badge: pendingReviewsCount > 0 ? pendingReviewsCount : undefined,
          badgeVariant: 'rose',
          subItems: [
            {
              id: 'product-reviews',
              label: 'Product Page',
              badge: pendingReviewsCount > 0 ? pendingReviewsCount : undefined,
            },
            {
              id: 'homepage-reviews',
              label: 'Homepage',
            },
          ],
        },
      ],
    },
    {
      title: 'CATALOG',
      items: [
        {
          id: 'catalog',
          label: 'Product Catalog',
          icon: Package,
          aliases: ['products', 'add-product', 'brands', 'attributes'],
          hasSubmenu: true,
          subItems: [
            { id: 'products', label: 'All Products' },
            { id: 'add-product', label: 'Add Product' },
            { id: 'brands', label: 'Brands' },
            { id: 'attributes', label: 'Attributes' },
          ],
        },
        {
          id: 'categories',
          label: 'Categories',
          icon: Shapes,
          aliases: ['category'],
        },
        {
          id: 'shipping-zones',
          label: 'Shipping Zones',
          icon: MapPin,
          aliases: ['shipping', 'shippingzones'],
        },
        {
          id: 'inventory',
          label: 'Stock & Inventory',
          icon: AlertTriangle,
          aliases: ['stock', 'stock-inventory'],
          badge: lowStockProducts.length > 0 ? lowStockProducts.length : undefined,
          badgeVariant: 'rose',
        },
      ],
    },
    {
      title: 'MARKETING & CONTENT',
      items: [
        {
          id: 'coupons',
          label: 'Coupons',
          icon: Tag,
        },
        {
          id: 'content',
          label: 'Content & Pages',
          icon: FileText,
          aliases: ['about-us'],
          hasSubmenu: true,
          subItems: [
            { id: 'about-us', label: 'About Us' },
            { id: 'content', label: 'Pages & Policies' },
          ],
        },
        {
          id: 'marketing',
          label: 'Marketing',
          icon: Bell,
        },
        {
          id: 'tracking',
          label: 'Tracking & Pixels',
          icon: Target,
        },
      ],
    },
    {
      title: 'FULFILLMENT & PAYMENTS',
      items: [
        {
          id: 'courier',
          label: 'Courier',
          icon: Truck,
          aliases: ['courier-steadfast', 'courier-pathao', 'courier-carrybee', 'courier-redx'],
        },
        {
          id: 'payments',
          label: 'Payment',
          icon: CreditCard,
          aliases: ['payment-cod', 'payment-bkash', 'payment-nagad', 'payment-rocket', 'payment-sslcommerz'],
        },
      ],
    },
    {
      title: 'SYSTEM & SETTINGS',
      items: [
        {
          id: 'staff',
          label: 'Staff & Roles',
          icon: UserCheck,
        },
        {
          id: 'system',
          label: 'System & Logs',
          icon: HardDrive,
          aliases: ['guide'],
        },
        {
          id: 'settings',
          label: 'Settings',
          icon: SettingsIcon,
        },
      ],
    },
  ];

  // Filter sidebar sections & sub-items strictly by RBAC permissions (Level 1 Enforcement)
  const visibleNavSections = useMemo(() => {
    return navSections
      .map((section) => {
        const visibleItems = section.items
          .map((item) => {
            if (item.hasSubmenu && item.subItems) {
              const allowedSubs = item.subItems.filter((sub) => canAccessSubTab(adminUser, sub.id));
              if (allowedSubs.length === 0) return null;
              return { ...item, subItems: allowedSubs };
            }
            return canAccessSubTab(adminUser, item.id) ? item : null;
          })
          .filter(Boolean) as NavItemConfig[];
        return { ...section, items: visibleItems };
      })
      .filter((section) => section.items.length > 0);
  }, [navSections, adminUser]);

  // Level 2 Enforcement: Route Guard check for active sub-tab
  const isCurrentRoutePermitted = useMemo(
    () => canAccessSubTab(adminUser, activeAdminSubTab),
    [adminUser, activeAdminSubTab]
  );

  const currentRouteRequirement = useMemo(
    () => getSubTabPermission(activeAdminSubTab),
    [activeAdminSubTab]
  );

  const currentRequiredModuleLabel = useMemo(() => {
    if (!currentRouteRequirement) return undefined;
    return RBAC_MODULES.find((m) => m.key === currentRouteRequirement.module)?.label || currentRouteRequirement.module;
  }, [currentRouteRequirement]);

  const adminDisplayName = adminUser?.name || user?.name || (settings?.storeName ? `${settings.storeName} Admin` : 'Md Ripon');
  const adminRole = adminUser?.role || adminUser?.designation || 'Admin';
  const adminInitial = adminDisplayName ? adminDisplayName.charAt(0).toUpperCase() : 'A';

  // Render Login Modal if not authenticated (all hooks have been safely executed above)
  if (!isAdminLoggedIn) {
    return <AdminLoginModal />;
  }

  return (
    <div className="admin-theme-isolated min-h-screen min-h-[100dvh] bg-slate-50/90 text-slate-900 flex flex-col md:flex-row relative font-sans antialiased">
      {/* Short Transition Loading Overlay */}
      {isExiting && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex flex-col items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl p-6 sm:p-7 flex flex-col items-center gap-3 shadow-2xl border border-slate-100 text-center max-w-xs w-full animate-in zoom-in-95 duration-150">
            <div className="w-9 h-9 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <p className="font-bold text-slate-800 text-xs sm:text-sm">
              {isExiting === 'logout' ? 'Signing out securely...' : 'Switching to Storefront...'}
            </p>
          </div>
        </div>
      )}

      {/* Desktop Sidebar (White Theme inspired by reference) */}
      <aside className="hidden md:flex w-[260px] bg-white text-slate-800 flex-col border-r border-slate-200/80 shrink-0 fixed top-0 left-0 bottom-0 h-screen z-30 shadow-xs">
        {/* Brand Header */}
        <div className="h-[80px] px-5 border-b border-slate-200/80 flex items-center justify-between shrink-0 bg-white">
          <div className="flex items-center gap-3.5 min-w-0">
            {(settings?.logoUrl || settings?.footerLogoUrl) && !logoError ? (
              <img
                src={settings?.logoUrl || settings?.footerLogoUrl}
                alt={settings?.storeName || 'UniqDrop'}
                className="h-10 sm:h-11 w-auto max-w-[56px] sm:max-w-[60px] object-contain shrink-0"
                onError={() => setLogoError(true)}
              />
            ) : null}
            <div className="flex flex-col min-w-0">
              <h2 className="font-extrabold text-[19px] sm:text-[21px] text-slate-900 leading-none tracking-tight truncate">
                {settings?.storeName ? (
                  settings.storeName.toLowerCase() === 'uniqdrop' ? (
                    <>Uniq<span className="text-blue-600 font-bold">Drop</span></>
                  ) : (
                    settings.storeName
                  )
                ) : (
                  <>Uniq<span className="text-blue-600 font-bold">Drop</span></>
                )}
              </h2>
              <span className="text-[10px] sm:text-[11px] text-slate-400 font-bold uppercase tracking-wider block mt-1">
                Admin Panel
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Items grouped in Sections */}
        <nav className="flex-1 px-3 py-2 space-y-3 overflow-y-auto custom-scrollbar">
          {visibleNavSections.map((section, sIdx) => (
            <div key={section.title || `section-${sIdx}`} className="space-y-1">
              {section.title && (
                <div className="px-3.5 pt-3.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 select-none">
                  {section.title}
                </div>
              )}
              {section.items.map((item) => {
                const Icon = item.icon;
                const isExpanded = Boolean(expandedMenus[item.id]);
                const isItemActive =
                  activeAdminSubTab === item.id ||
                  Boolean(item.aliases && item.aliases.includes(activeAdminSubTab as string)) ||
                  Boolean(item.subItems && item.subItems.some((s) => s.id === activeAdminSubTab));

                return (
                  <div key={item.id} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        if (item.hasSubmenu) {
                          toggleMenu(item.id);
                        } else {
                          setActiveAdminSubTab(item.id);
                        }
                      }}
                      className={`group w-full text-left px-3.5 py-2.5 rounded-xl flex items-center justify-between transition-all duration-200 ease-out cursor-pointer active:scale-[0.98] ${isItemActive
                        ? 'bg-blue-600 text-white font-medium'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 hover:translate-x-1 font-normal'
                        }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={`w-5 h-5 shrink-0 transition-all duration-200 ${isItemActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700 group-hover:scale-110'
                            }`}
                        />
                        <span
                          className={`text-[14px] truncate leading-tight ${isItemActive ? 'text-white font-semibold' : 'text-slate-700 group-hover:text-slate-900 font-medium'
                            }`}
                        >
                          {item.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        {typeof item.badge === 'number' && item.badge > 0 && (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full min-w-[20px] text-center shadow-xs transition-colors ${isItemActive
                              ? 'bg-white text-blue-600'
                              : 'bg-red-500 text-white'
                              }`}
                          >
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}

                        {item.hasSubmenu && (
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-200 shrink-0 ${isExpanded ? 'rotate-180' : ''
                              } ${isItemActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-600'}`}
                          />
                        )}
                      </div>
                    </button>

                    {/* Nested Submenu */}
                    {item.hasSubmenu && isExpanded && item.subItems && (
                      <div className="ml-5 pl-3.5 border-l-2 border-slate-100 my-1 space-y-0.5 py-1 animate-in fade-in duration-150">
                        {item.subItems.map((sub) => {
                          const isSubActive =
                            (item.id === 'catalog' && (
                              (sub.id === 'products' && (activeAdminSubTab === 'catalog' || activeAdminSubTab === 'products') && !window.location.pathname.includes('/products/create')) ||
                              (sub.id === 'add-product' && (activeAdminSubTab === 'add-product' || window.location.pathname.includes('/products/create') || window.location.pathname.includes('/catalog/create'))) ||
                              (sub.id === 'brands' && activeAdminSubTab === 'brands') ||
                              (sub.id === 'attributes' && activeAdminSubTab === 'attributes')
                            )) ||
                            (item.id === 'reviews' && (
                              (sub.id === 'product-reviews' && (activeAdminSubTab === 'reviews' || activeAdminSubTab === 'product-reviews')) ||
                              (sub.id === 'homepage-reviews' && activeAdminSubTab === 'homepage-reviews')
                            )) ||
                            activeAdminSubTab === sub.id;

                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                setActiveAdminSubTab(sub.id);
                              }}
                              className={`w-full text-left px-3 py-1.5 rounded-lg text-[13px] flex items-center justify-between gap-2.5 transition-all duration-200 ease-out cursor-pointer active:scale-[0.98] ${isSubActive
                                ? 'bg-blue-50 text-blue-700 font-medium translate-x-0.5'
                                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50 hover:translate-x-1 font-normal'
                                }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`rounded-full transition-all shrink-0 ${isSubActive
                                    ? 'w-2 h-2 bg-blue-600 ring-2 ring-blue-100'
                                    : 'w-1.5 h-1.5 bg-slate-300'
                                    }`}
                                />
                                <span className="truncate">{sub.label}</span>
                              </div>
                              {typeof sub.badge === 'number' && sub.badge > 0 && (
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-red-500 text-white shrink-0">
                                  {sub.badge > 99 ? '99+' : sub.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer Logout Button */}
        <div className="p-3 border-t border-slate-100 bg-white shrink-0">
          <button
            type="button"
            onClick={handleAdminSignOut}
            disabled={isExiting !== null}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14px] font-medium text-red-600 hover:text-red-700 hover:bg-red-50/80 hover:translate-x-1 active:scale-[0.98] transition-all duration-200 ease-out cursor-pointer group disabled:opacity-50"
          >
            <LogOut className="w-5 h-5 text-red-600 group-hover:text-red-700 group-hover:scale-110 transition-transform duration-200 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 md:ml-[260px] flex flex-col min-h-screen min-h-[100dvh]">
        {/* Top Header Bar for Desktop (Fixed/Sticky flush with top, aligned with logo section) */}
        <header className="hidden md:flex h-[80px] px-6 items-center justify-between gap-4 bg-white border-b border-slate-200/80 sticky top-0 z-30">
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-bold">Store: Online</span>
              <span className="text-slate-400 text-[11px]">(Asia/Dhaka)</span>
            </div>
          </div>

          {/* Global Omnibar Search */}
          <div ref={searchContainerRef} className="relative flex-1 max-w-lg">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="search"
                name="admin-global-omnibar-search"
                id="admin-global-omnibar-search"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                data-lpignore="true"
                data-form-type="other"
                aria-autocomplete="none"
                value={globalSearchQuery}
                onChange={(e) => {
                  // Guard against browser password autofill:
                  // Only accept input if the search bar is genuinely focused by the user
                  if (document.activeElement === searchInputRef.current) {
                    setGlobalSearchQuery(e.target.value);
                    setIsSearchOpen(true);
                  }
                }}
                onFocus={() => {
                  if (globalSearchQuery.trim()) {
                    setIsSearchOpen(true);
                  }
                }}
                placeholder="Search orders (#UD-), products, SKUs, customer phone numbers..."
                className="w-full bg-white hover:border-slate-300 focus:border-blue-500 rounded-xl pl-9.5 pr-8 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 border border-slate-200/90 transition-all font-medium"
              />
              {globalSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setGlobalSearchQuery('');
                    setIsSearchOpen(false);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Omnibar Dropdown Results */}
            {isSearchOpen && globalSearchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150 max-h-[420px] overflow-y-auto">
                <div className="p-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-bold">
                  <span>Search Results for "{globalSearchQuery}"</span>
                  <span>{totalSearchResults} matches found</span>
                </div>

                {totalSearchResults === 0 ? (
                  <div className="p-8 text-center text-slate-400 text-xs">
                    No matching orders, products, or customers found.
                  </div>
                ) : (
                  <div className="p-2 space-y-3">
                    {/* Orders Section */}
                    {matchedOrders.length > 0 && (
                      <div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-2 block mb-1">
                          Orders ({matchedOrders.length})
                        </span>
                        <div className="space-y-1">
                          {matchedOrders.map((o) => (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => {
                                setOrderInitialId(o.id);
                                setActiveAdminSubTab('orders', false, o.id);
                                setIsSearchOpen(false);
                                setGlobalSearchQuery('');
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-blue-50/70 transition-colors flex items-center justify-between text-xs cursor-pointer"
                            >
                              <div className="flex items-center gap-2">
                                <ShoppingBag className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                <div>
                                  <span className="font-extrabold text-slate-900">#{o.id}</span>
                                  <span className="text-slate-500 ml-2 font-medium">
                                    {o.shippingAddress?.fullName || 'Customer'} ({o.shippingAddress?.phone || '—'})
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-slate-800">৳{o.totalAmount}</span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${o.orderStatus === 'Delivered'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : o.orderStatus === 'Pending'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-slate-100 text-slate-700'
                                  }`}>
                                  {o.orderStatus}
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Products Section */}
                    {matchedProducts.length > 0 && (
                      <div className="border-t border-slate-100 pt-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-2 block mb-1">
                          Products ({matchedProducts.length})
                        </span>
                        <div className="space-y-1">
                          {matchedProducts.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setActiveAdminSubTab('products');
                                setIsSearchOpen(false);
                                setGlobalSearchQuery('');
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-indigo-50/70 transition-colors flex items-center justify-between text-xs cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5">
                                {p.images?.[0] ? (
                                  <img
                                    src={p.images[0]}
                                    alt=""
                                    className="w-6 h-6 rounded-md object-cover border border-slate-200"
                                  />
                                ) : (
                                  <Package className="w-4 h-4 text-indigo-600 shrink-0" />
                                )}
                                <div>
                                  <span className="font-extrabold text-slate-900">{p.name}</span>
                                  <span className="text-slate-400 ml-2 text-[11px]">
                                    SKU: {p.sku || 'N/A'}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-slate-800">৳{p.salePrice || p.regularPrice}</span>
                                <span className="text-[10px] text-slate-500 font-medium">Stock: {p.stockQuantity}</span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Customers Section */}
                    {matchedCustomers.length > 0 && (
                      <div className="border-t border-slate-100 pt-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-2 block mb-1">
                          Customers ({matchedCustomers.length})
                        </span>
                        <div className="space-y-1">
                          {matchedCustomers.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setActiveAdminSubTab('customers');
                                setIsSearchOpen(false);
                                setGlobalSearchQuery('');
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-emerald-50/70 transition-colors flex items-center justify-between text-xs cursor-pointer"
                            >
                              <div className="flex items-center gap-2">
                                <Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <div>
                                  <span className="font-extrabold text-slate-900">{c.name}</span>
                                  <span className="text-slate-500 ml-2 text-[11px]">{c.phone}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 text-[11px]">
                                {(() => {
                                  const custOrders = getCustomerOrders(c, orders);
                                  const spent = getCustomerTotalSpent(custOrders);
                                  return (
                                    <>
                                      <span className="text-slate-500">{custOrders.length} orders</span>
                                      <span className="font-extrabold text-slate-800">৳{spent.toLocaleString()}</span>
                                    </>
                                  );
                                })()}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Storefront Button */}
            <button
              type="button"
              onClick={handleReturnToStorefront}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100/80 text-blue-600 text-xs sm:text-sm font-medium transition-all cursor-pointer"
              title="Storefront"
            >
              <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
              <span>Storefront</span>
            </button>

            {/* Notification Bell with Badge */}
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                className={`relative p-2 rounded-xl transition-all cursor-pointer ${isNotificationsOpen
                  ? 'bg-blue-50 text-blue-600 ring-2 ring-blue-500/20'
                  : 'text-blue-600 hover:text-blue-700 hover:bg-blue-50/70'
                  }`}
                title="Notifications"
                aria-label="Admin Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-rose-500 text-white rounded-full text-[10px] font-extrabold flex items-center justify-center shadow-xs animate-pulse">
                    {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                  </span>
                )}
              </button>

              {/* Notification Popover Drawer (Matching Reference Design) */}
              {isNotificationsOpen && (
                <div className="absolute right-0 top-full mt-2 w-[320px] sm:w-[350px] bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                  {/* Popover Header */}
                  <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 bg-white">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-blue-600">
                        Notifications
                      </h3>
                      {unreadNotificationsCount > 0 && (
                        <span className="text-[10px] font-bold bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full">
                          {unreadNotificationsCount} New
                        </span>
                      )}
                    </div>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllNotificationsAsRead}
                        className="text-[11px] font-normal text-slate-500 hover:text-blue-600 transition-colors flex items-center gap-1 cursor-pointer"
                        title="Mark all as read"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  {/* Notification Items List */}
                  <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
                    {adminNotifications.length > 0 ? (
                      adminNotifications.map((notif) => (
                        <div
                          key={notif.id}
                          onClick={() => handleNotificationItemClick(notif)}
                          className={`p-3.5 sm:px-4 hover:bg-slate-50/90 transition-colors cursor-pointer group flex items-start justify-between gap-3 relative ${!notif.isRead ? 'bg-blue-50/30' : ''
                            }`}
                        >
                          <div className="flex-1 min-w-0 pr-1">
                            <div className="flex items-center gap-2">
                              {!notif.isRead && (
                                <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                              )}
                              <p className="text-sm font-bold text-blue-600 truncate">
                                {notif.title}
                              </p>
                            </div>
                            <p className="text-xs text-slate-600 font-medium mt-1 leading-snug break-words">
                              {notif.subtitle}
                            </p>
                            <span className="text-[11px] text-slate-400 mt-1.5 block font-normal">
                              {formatTimeAgo(notif.time)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => handleDeleteNotification(e, notif.id)}
                            className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all shrink-0 cursor-pointer"
                            title="Remove notification"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    ) : (
                      <div className="p-8 text-center">
                        <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center mx-auto mb-2">
                          <Bell className="w-5 h-5 opacity-60" />
                        </div>
                        <p className="text-xs font-bold text-slate-700">No notifications yet</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          New orders and important store events will appear here.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Popover Footer (Matching Reference Design: View All Orders) */}
                  <div className="border-t border-slate-100 p-2.5 bg-slate-50/50 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setOrderInitialId(undefined);
                        setActiveAdminSubTab('orders');
                        setIsNotificationsOpen(false);
                      }}
                      className="text-xs sm:text-sm font-semibold text-blue-600 hover:text-blue-700 hover:underline transition-all cursor-pointer py-1"
                    >
                      View All Orders
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="h-4 w-px bg-slate-200" />

            {/* Profile Dropdown Container */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className={`relative rounded-full transition-all duration-200 cursor-pointer focus:outline-none shrink-0 ${isProfileMenuOpen
                  ? 'ring-2 ring-blue-600 ring-offset-2 ring-offset-white scale-105'
                  : 'ring-1 ring-slate-200 hover:ring-2 hover:ring-blue-500/60 hover:scale-105 active:scale-95'
                  }`}
                title="Account Menu"
              >
                <div className="relative shrink-0">
                  {adminUser?.avatarUrl ? (
                    <img
                      src={adminUser.avatarUrl}
                      alt={adminDisplayName}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs sm:text-sm shadow-2xs">
                      {adminInitial}
                    </div>
                  )}
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white absolute -bottom-0.5 -right-0.5" />
                </div>
              </button>

              {/* Profile Dropdown Menu Popup with Modern Hover Animations */}
              {isProfileMenuOpen && (
                <div className="absolute right-0 mt-3 w-64 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-xl shadow-slate-900/10 z-50 overflow-hidden animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-150">
                  {/* Dropdown Header: Avatar, Name & Role Badge */}
                  <div className="p-3.5 border-b border-slate-100 bg-slate-50/60 flex items-center gap-3">
                    <div className="relative shrink-0">
                      {adminUser?.avatarUrl ? (
                        <img
                          src={adminUser.avatarUrl}
                          alt={adminDisplayName}
                          className="w-10 h-10 rounded-full object-cover ring-2 ring-white shadow-2xs"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-2xs ring-2 ring-white">
                          {adminInitial}
                        </div>
                      )}
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-1.5 ring-white absolute -bottom-0.5 -right-0.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900 text-xs sm:text-sm truncate leading-tight">
                        {adminDisplayName}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {adminUser?.email || 'admin@uniqdrop.shop'}
                      </p>
                      <span className="inline-block px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold uppercase tracking-wider mt-1">
                        {adminRole}
                      </span>
                    </div>
                  </div>

                  {/* Menu Options with Modern Hover Animations */}
                  <div className="p-1.5 space-y-1">
                    {/* My Profile */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        setActiveAdminSubTab('profile');
                      }}
                      className={`w-full flex items-center justify-between p-2 rounded-xl text-xs font-medium transition-all duration-150 cursor-pointer group ${activeAdminSubTab === 'profile'
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 hover:translate-x-0.5'
                        }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-slate-100 group-hover:bg-blue-50 group-hover:text-blue-600 flex items-center justify-center text-slate-500 transition-colors">
                          <User className="w-3.5 h-3.5" />
                        </div>
                        <span>My Profile</span>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 group-hover:translate-x-0.5 transition-all" />
                    </button>

                    {/* Setting (hidden if no site_settings:view permission) */}
                    {can('site_settings', 'view') && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          setActiveAdminSubTab('settings');
                        }}
                        className={`w-full flex items-center justify-between p-2 rounded-xl text-xs font-medium transition-all duration-150 cursor-pointer group ${activeAdminSubTab === 'settings'
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 hover:translate-x-0.5'
                          }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-slate-100 group-hover:bg-blue-50 group-hover:text-blue-600 flex items-center justify-center text-slate-500 transition-colors">
                            <SettingsIcon className="w-3.5 h-3.5" />
                          </div>
                          <span>Setting</span>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 group-hover:translate-x-0.5 transition-all" />
                      </button>
                    )}
                  </div>

                  {/* Divider */}
                  <div className="border-t border-slate-100" />

                  {/* Logout Option */}
                  <div className="p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        handleAdminSignOut();
                      }}
                      className="w-full flex items-center justify-between p-2 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50/80 hover:text-rose-700 hover:translate-x-0.5 transition-all duration-150 cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-rose-50 group-hover:bg-rose-100 flex items-center justify-center text-rose-600 transition-colors">
                          <LogOut className="w-3.5 h-3.5" />
                        </div>
                        <span>Logout</span>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Top Header Bar for Mobile (Flush with top, edge-to-edge full width, sticky top-0) */}
        <header className="md:hidden sticky top-0 z-40 w-full min-h-[58px] sm:min-h-[62px] bg-white border-b border-slate-200/80 px-3.5 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {(settings?.logoUrl || settings?.footerLogoUrl) && !logoError ? (
              <img
                src={settings?.logoUrl || settings?.footerLogoUrl}
                alt={settings?.storeName || 'UniqDrop'}
                className="h-8 sm:h-9 w-auto max-w-[42px] sm:max-w-[48px] object-contain shrink-0"
                onError={() => setLogoError(true)}
              />
            ) : null}
            <div className="min-w-0">
              <h2 className="font-bold text-[15px] sm:text-base text-slate-900 leading-tight truncate">
                {settings?.storeName ? (
                  settings.storeName.toLowerCase() === 'uniqdrop' ? (
                    <>Uniq<span className="text-blue-600 font-bold">Drop</span></>
                  ) : (
                    settings.storeName
                  )
                ) : (
                  <>Uniq<span className="text-blue-600 font-bold">Drop</span></>
                )}
              </h2>
              <span className="text-[10px] sm:text-[11px] text-slate-400 font-bold uppercase tracking-wider block mt-0.5">
                Admin Panel
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReturnToStorefront}
              title="Storefront"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-blue-50 text-blue-600 text-xs font-semibold hover:bg-blue-100 active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Storefront</span>
            </button>

            <div ref={mobileNotifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0 ${isNotificationsOpen
                  ? 'bg-blue-50 text-blue-600 ring-2 ring-blue-500/20'
                  : 'text-slate-600 hover:text-blue-600 hover:bg-blue-50'
                  }`}
                title="Notifications"
                aria-label="Admin Notifications"
              >
                <Bell className="w-5 h-5 shrink-0" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white rounded-full text-[10px] font-extrabold flex items-center justify-center shadow-xs animate-pulse">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>

              {/* Mobile Popover */}
              {isNotificationsOpen && (
                <div className="md:hidden fixed right-3 sm:right-4 top-15 sm:top-16 w-[300px] sm:w-[330px] max-w-[calc(100vw-24px)] bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-white">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-blue-600">Notifications</h3>
                      {unreadNotificationsCount > 0 && (
                        <span className="text-[10px] font-bold bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full">
                          {unreadNotificationsCount} New
                        </span>
                      )}
                    </div>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllNotificationsAsRead}
                        className="text-[11px] font-normal text-slate-500 hover:text-blue-600 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-[320px] overflow-y-auto divide-y divide-slate-100">
                    {adminNotifications.length > 0 ? (
                      adminNotifications.map((notif) => (
                        <div
                          key={notif.id}
                          onClick={() => handleNotificationItemClick(notif)}
                          className={`p-3 hover:bg-slate-50 transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${!notif.isRead ? 'bg-blue-50/30' : ''
                            }`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              {!notif.isRead && (
                                <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                              )}
                              <p className="text-xs font-bold text-blue-600 truncate">{notif.title}</p>
                            </div>
                            <p className="text-xs text-slate-600 font-medium mt-0.5 line-clamp-2">{notif.subtitle}</p>
                            <span className="text-[10px] text-slate-400 mt-1 block font-normal">{formatTimeAgo(notif.time)}</span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteNotification(e, notif.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    ) : (
                      <div className="p-6 text-center text-xs text-slate-400">
                        No notifications yet.
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-100 p-2.5 bg-slate-50/50 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setOrderInitialId(undefined);
                        setActiveAdminSubTab('orders');
                        setIsNotificationsOpen(false);
                      }}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline transition-all cursor-pointer py-1"
                    >
                      View All Orders
                    </button>
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-slate-700 hover:text-slate-900 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer shrink-0"
              title="Toggle Menu"
            >
              {mobileSidebarOpen ? <X className="w-5 h-5 sm:w-5.5 sm:h-5.5" /> : <Menu className="w-5 h-5 sm:w-5.5 sm:h-5.5" />}
            </button>
          </div>
        </header>

        {/* Mobile Sidebar Drawer Overlay */}
        <div
          className={`md:hidden fixed inset-0 z-50 flex justify-end overflow-hidden transition-all duration-300 ease-out ${mobileSidebarOpen ? 'pointer-events-auto visible' : 'pointer-events-none invisible'
            }`}
          aria-hidden={!mobileSidebarOpen}
        >
          {/* Backdrop Blur */}
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className={`absolute inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity duration-300 ease-out ${mobileSidebarOpen ? 'opacity-100' : 'opacity-0'
              }`}
          />

          {/* Smooth Sliding Drawer Panel (Slides in from Right) */}
          <div
            className={`relative z-10 w-[84%] max-w-[320px] h-full h-[100dvh] bg-white flex flex-col shadow-2xl border-l border-slate-200/80 transform transition-transform duration-300 ease-out ${mobileSidebarOpen ? 'translate-x-0' : 'translate-x-full'
              }`}
          >
            {/* Drawer Header */}
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                {(settings?.logoUrl || settings?.footerLogoUrl) && !logoError ? (
                  <img
                    src={settings?.logoUrl || settings?.footerLogoUrl}
                    alt={settings?.storeName || 'UniqDrop'}
                    className="h-9 sm:h-10 w-auto max-w-[50px] object-contain shrink-0"
                    onError={() => setLogoError(true)}
                  />
                ) : null}
                <div className="min-w-0">
                  <span className="font-extrabold text-base sm:text-lg text-slate-900 block leading-none truncate">
                    {settings?.storeName ? (
                      settings.storeName.toLowerCase() === 'uniqdrop' ? (
                        <>Uniq<span className="text-blue-600 font-bold">Drop</span></>
                      ) : (
                        settings.storeName
                      )
                    ) : (
                      <>Uniq<span className="text-blue-600 font-bold">Drop</span></>
                    )}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mt-1">
                    Admin Panel
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <AdminBadge variant="success" size="sm" dot title="Owner Account Active">
                  Active
                </AdminBadge>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
                  title="Close Menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Navigation Sections */}
            <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-3 custom-scrollbar">
              {visibleNavSections.map((section, sIdx) => (
                <div key={section.title || `m-section-${sIdx}`} className="space-y-1">
                  {section.title && (
                    <div className="px-3.5 pt-3.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 select-none">
                      {section.title}
                    </div>
                  )}
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isExpanded = Boolean(expandedMenus[item.id]);
                    const isItemActive =
                      activeAdminSubTab === item.id ||
                      Boolean(item.aliases && item.aliases.includes(activeAdminSubTab as string)) ||
                      Boolean(item.subItems && item.subItems.some((s) => s.id === activeAdminSubTab));

                    return (
                      <div key={item.id} className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            if (item.hasSubmenu) {
                              toggleMenu(item.id);
                            } else {
                              setActiveAdminSubTab(item.id);
                              setMobileSidebarOpen(false);
                            }
                          }}
                          className={`group w-full text-left px-3.5 py-2.5 rounded-xl flex items-center justify-between transition-all duration-200 ease-out cursor-pointer active:scale-[0.98] ${isItemActive
                            ? 'bg-blue-600 text-white font-medium'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 hover:translate-x-1 font-normal'
                            }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon
                              className={`w-5 h-5 shrink-0 transition-all duration-200 ${isItemActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700 group-hover:scale-110'
                                }`}
                            />
                            <span
                              className={`text-[14px] truncate leading-tight ${isItemActive ? 'text-white font-semibold' : 'text-slate-700 group-hover:text-slate-900 font-medium'
                                }`}
                            >
                              {item.label}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 ml-2">
                            {typeof item.badge === 'number' && item.badge > 0 && (
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full min-w-[20px] text-center shadow-xs transition-colors ${isItemActive
                                  ? 'bg-white text-blue-600'
                                  : 'bg-red-500 text-white'
                                  }`}
                              >
                                {item.badge > 99 ? '99+' : item.badge}
                              </span>
                            )}

                            {item.hasSubmenu && (
                              <ChevronDown
                                className={`w-4 h-4 transition-transform duration-200 shrink-0 ${isExpanded ? 'rotate-180' : ''
                                  } ${isItemActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-600'}`}
                              />
                            )}
                          </div>
                        </button>

                        {item.hasSubmenu && isExpanded && item.subItems && (
                          <div className="ml-5 pl-3.5 border-l-2 border-slate-100 my-1 space-y-0.5 py-1">
                            {item.subItems.map((sub) => {
                              const isSubActive =
                                (item.id === 'catalog' && (
                                  (sub.id === 'products' && (activeAdminSubTab === 'catalog' || activeAdminSubTab === 'products') && !window.location.pathname.includes('/products/create')) ||
                                  (sub.id === 'add-product' && (activeAdminSubTab === 'add-product' || window.location.pathname.includes('/products/create') || window.location.pathname.includes('/catalog/create'))) ||
                                  (sub.id === 'brands' && activeAdminSubTab === 'brands') ||
                                  (sub.id === 'attributes' && activeAdminSubTab === 'attributes')
                                )) ||
                                (item.id === 'reviews' && (
                                  (sub.id === 'product-reviews' && (activeAdminSubTab === 'reviews' || activeAdminSubTab === 'product-reviews')) ||
                                  (sub.id === 'homepage-reviews' && activeAdminSubTab === 'homepage-reviews')
                                )) ||
                                activeAdminSubTab === sub.id;

                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => {
                                    setActiveAdminSubTab(sub.id);
                                    setMobileSidebarOpen(false);
                                  }}
                                  className={`w-full text-left px-3 py-1.5 rounded-lg text-[13px] flex items-center justify-between gap-2.5 transition-all duration-200 ease-out cursor-pointer active:scale-[0.98] ${isSubActive
                                    ? 'bg-blue-50 text-blue-700 font-medium translate-x-0.5'
                                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50 hover:translate-x-1 font-normal'
                                    }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={`rounded-full transition-all shrink-0 ${isSubActive
                                        ? 'w-2 h-2 bg-blue-600 ring-2 ring-blue-100'
                                        : 'w-1.5 h-1.5 bg-slate-300'
                                        }`}
                                    />
                                    <span className="truncate">{sub.label}</span>
                                  </div>
                                  {typeof sub.badge === 'number' && sub.badge > 0 && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-red-500 text-white shrink-0">
                                      {sub.badge > 99 ? '99+' : sub.badge}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </nav>

            {/* Drawer Footer Logout Button */}
            <div className="p-3 border-t border-slate-100 bg-white shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileSidebarOpen(false);
                  handleAdminSignOut();
                }}
                disabled={isExiting !== null}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14px] font-medium text-red-600 hover:text-red-700 hover:bg-red-50/80 hover:translate-x-1 active:scale-[0.98] transition-all duration-200 ease-out cursor-pointer group disabled:opacity-50"
              >
                <LogOut className="w-5 h-5 text-red-600 group-hover:text-red-700 group-hover:scale-110 transition-transform duration-200 shrink-0" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <main className="flex-1 px-3 py-4 sm:px-4 sm:py-6 w-full space-y-6 pb-12 sm:pb-16">

          {/* Mandatory Password Change Gate for Newly Invited or Password-Reset Staff */}
          {adminUser?.mustChangePassword && (
            <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 sm:p-7 space-y-5">
                <div className="space-y-1">
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold">
                    Action Required
                  </span>
                  <h2 className="text-lg font-extrabold text-slate-900">Set Your New Password</h2>
                  <p className="text-xs text-slate-500">
                    For your security, please replace your temporary password before continuing to the UniqDrop Admin Panel.
                  </p>
                </div>
                <form onSubmit={handleMandatoryPasswordChange} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Temporary Password *</label>
                    <input
                      type="password"
                      required
                      value={forcePassCurrent}
                      onChange={(e) => setForcePassCurrent(e.target.value)}
                      placeholder="Enter temporary password"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (min 8 chars) *</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={forcePassNew}
                      onChange={(e) => setForcePassNew(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password *</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={forcePassConfirm}
                      onChange={(e) => setForcePassConfirm(e.target.value)}
                      placeholder="Repeat new password"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleAdminSignOut}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium cursor-pointer"
                    >
                      Sign Out
                    </button>
                    <button
                      type="submit"
                      disabled={isUpdatingForcePass}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-all cursor-pointer disabled:opacity-60"
                    >
                      {isUpdatingForcePass ? 'Updating...' : 'Save New Password'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Dynamic Admin Sub-view rendering with Level-2 Route Guard (403 Forbidden on unauthorized URL access) */}
          <div key={activeAdminSubTab} className="animate-in fade-in-50 duration-200 ease-out space-y-6">
            {!isCurrentRoutePermitted ? (
              <AccessDenied403
                roleName={adminRole}
                requiredModule={currentRequiredModuleLabel}
                requiredAction={currentRouteRequirement?.action || 'view'}
                attemptedPath={typeof window !== 'undefined' ? window.location.pathname : `/uniqdrop-admin/${activeAdminSubTab}`}
                onGoBack={() => setActiveAdminSubTab(getFirstPermittedSubTab(adminUser) as AdminSubTab, true)}
              />
            ) : (
              <>
                {activeAdminSubTab === 'dashboard' && (
                  <AdminDashboard
                    onNavigate={(t, subTab) => {
                      let targetOrderId: string | undefined = undefined;
                      if (t === 'orders') {
                        const knownStatuses = [
                          'all',
                          'needs review',
                          'pending',
                          'confirmed',
                          'processing',
                          'shipped',
                          'out for delivery',
                          'delivered',
                          'cancelled',
                          'returned',
                        ];
                        if (subTab && knownStatuses.includes(subTab.toLowerCase())) {
                          setOrderInitialStatus(subTab);
                          setOrderInitialId(undefined);
                        } else if (subTab) {
                          targetOrderId = subTab;
                          setOrderInitialStatus('All');
                          setOrderInitialId(subTab);
                        } else {
                          setOrderInitialStatus('All');
                          setOrderInitialId(undefined);
                        }
                      }
                      setActiveAdminSubTab(t as AdminSubTab, false, targetOrderId);
                    }}
                  />
                )}

                {activeAdminSubTab === 'orders' && (
                  <OrderManager
                    key={`orders-manager-${ordersViewNonce}`}
                    initialStatus={orderInitialStatus}
                    initialOrderId={orderInitialId}
                    onClearInitialOrderId={() => setOrderInitialId(undefined)}
                  />
                )}

                {(activeAdminSubTab === 'abandoned-carts' || (activeAdminSubTab as string) === 'abandoned') && (
                  <AbandonedCartsManager />
                )}

                {(activeAdminSubTab === 'expenses' || (activeAdminSubTab as string) === 'expense' || activeAdminSubTab === 'add-expense') && (
                  <ExpenseManager
                    initialOpenAdd={activeAdminSubTab === 'add-expense'}
                    onCloseAddRoute={() => {
                      if (activeAdminSubTab === 'add-expense') {
                        setActiveAdminSubTab('expenses');
                      }
                    }}
                  />
                )}

                {/* Product Catalog / All Products */}
                {(activeAdminSubTab === 'catalog' || activeAdminSubTab === 'products') && (
                  <ProductManager onNavigateToAdd={() => setActiveAdminSubTab('add-product')} />
                )}

                {/* Add Product Directly */}
                {activeAdminSubTab === 'add-product' && (
                  <ProductFormPage
                    onBack={() => setActiveAdminSubTab('products')}
                    onSuccess={() => setActiveAdminSubTab('products')}
                  />
                )}

                {/* Categories Dedicated Page */}
                {activeAdminSubTab === 'categories' && (
                  <CategoryManager />
                )}

                {/* Brands Dedicated Page */}
                {activeAdminSubTab === 'brands' && (
                  <BrandManager />
                )}

                {/* Attributes Dedicated Page */}
                {activeAdminSubTab === 'attributes' && (
                  <AttributeManager />
                )}

                {/* Shipping Zones Dedicated Page */}
                {activeAdminSubTab === 'shipping-zones' && (
                  <ShippingZonesManager />
                )}

                {(activeAdminSubTab === 'inventory' || (activeAdminSubTab as string) === 'stock') && <InventoryManager />}
                {activeAdminSubTab === 'customers' && <CustomerManager />}
                {(activeAdminSubTab === 'messages' || (activeAdminSubTab as string) === 'inbox') && (
                  <ContactMessagesManager
                    initialSelectedId={selectedNotificationMessageId}
                    onClearInitialSelectedId={() => setSelectedNotificationMessageId(null)}
                  />
                )}
                {activeAdminSubTab === 'coupons' && <CouponManager />}
                {(activeAdminSubTab === 'reviews' ||
                  activeAdminSubTab === 'product-reviews' ||
                  activeAdminSubTab === 'homepage-reviews') && (
                    <ReviewImageManager
                      initialSection={
                        activeAdminSubTab === 'homepage-reviews'
                          ? 'storefront-images'
                          : 'product-reviews'
                      }
                      initialReviewId={selectedNotificationReviewId}
                      onClearInitialReviewId={() => setSelectedNotificationReviewId(null)}
                    />
                  )}
                {(activeAdminSubTab === 'courier' ||
                  activeAdminSubTab === 'courier-steadfast' ||
                  activeAdminSubTab === 'courier-pathao' ||
                  activeAdminSubTab === 'courier-carrybee' ||
                  activeAdminSubTab === 'courier-redx') && (
                    <CourierManager
                      initialCourier={
                        activeAdminSubTab === 'courier-pathao'
                          ? 'Pathao'
                          : activeAdminSubTab === 'courier-carrybee'
                            ? 'CarryBee'
                            : activeAdminSubTab === 'courier-redx'
                              ? 'RedX'
                              : activeAdminSubTab === 'courier-steadfast'
                                ? 'Steadfast'
                                : ((settings?.courierSettings?.defaultCourier as any) || 'Steadfast')
                      }
                      onSelectCourier={(c) => {
                        if (c === 'Steadfast') setActiveAdminSubTab('courier-steadfast');
                        if (c === 'Pathao') setActiveAdminSubTab('courier-pathao');
                        if (c === 'CarryBee') setActiveAdminSubTab('courier-carrybee');
                        if (c === 'RedX') setActiveAdminSubTab('courier-redx');
                      }}
                    />
                  )}
                {(activeAdminSubTab === 'payments' ||
                  activeAdminSubTab === 'payment-cod' ||
                  activeAdminSubTab === 'payment-bkash' ||
                  activeAdminSubTab === 'payment-nagad' ||
                  activeAdminSubTab === 'payment-rocket' ||
                  activeAdminSubTab === 'payment-sslcommerz') && (
                    <PaymentsManager
                      initialPayment={
                        activeAdminSubTab === 'payment-bkash'
                          ? 'bkash'
                          : activeAdminSubTab === 'payment-nagad'
                            ? 'nagad'
                            : activeAdminSubTab === 'payment-rocket'
                              ? 'rocket'
                              : activeAdminSubTab === 'payment-sslcommerz'
                                ? 'sslcommerz'
                                : 'cod'
                      }
                      onSelectPayment={(p) => {
                        if (p === 'cod') setActiveAdminSubTab('payment-cod');
                        if (p === 'bkash') setActiveAdminSubTab('payment-bkash');
                        if (p === 'nagad') setActiveAdminSubTab('payment-nagad');
                        if (p === 'rocket') setActiveAdminSubTab('payment-rocket');
                        if (p === 'sslcommerz') setActiveAdminSubTab('payment-sslcommerz');
                      }}
                    />
                  )}
                {activeAdminSubTab === 'marketing' && <MarketingManager />}
                {activeAdminSubTab === 'tracking' && <TrackingPixelsManager initialTab={initialRoute.action} />}
                {activeAdminSubTab === 'banners' && <BannerManager />}
                {activeAdminSubTab === 'about-us' && <AboutUsManager />}
                {activeAdminSubTab === 'content' && <ContentManager initialTab={initialRoute.action} />}
                {activeAdminSubTab === 'staff' && <StaffManager />}
                {(activeAdminSubTab === 'reports' || activeAdminSubTab === 'analytics') && (
                  <ReportsManager
                    onNavigate={(t, subTab) => {
                      let targetOrderId: string | undefined = undefined;
                      if (t === 'orders') {
                        const knownStatuses = [
                          'all',
                          'needs review',
                          'pending',
                          'confirmed',
                          'processing',
                          'shipped',
                          'out for delivery',
                          'delivered',
                          'cancelled',
                          'returned',
                        ];
                        if (subTab && knownStatuses.includes(subTab.toLowerCase())) {
                          setOrderInitialStatus(subTab);
                          setOrderInitialId(undefined);
                        } else if (subTab) {
                          targetOrderId = subTab;
                          setOrderInitialStatus('All');
                          setOrderInitialId(subTab);
                        } else {
                          setOrderInitialStatus('All');
                          setOrderInitialId(undefined);
                        }
                      }
                      setActiveAdminSubTab(t as AdminSubTab, false, targetOrderId);
                    }}
                  />
                )}
                {(activeAdminSubTab === 'settings' || activeAdminSubTab === 'fraud-guard') && (
                  <SettingsManager initialTab={activeAdminSubTab === 'fraud-guard' ? 'fraud-guard' : initialRoute.action} />
                )}
                {(activeAdminSubTab === 'system' || activeAdminSubTab === 'guide') && (
                  <SystemManager initialTab={activeAdminSubTab === 'guide' ? 'docs' : 'activity'} />
                )}
                {activeAdminSubTab === 'profile' && (
                  <AdminProfileManager onProfileUpdated={(p) => setAdminUser(p)} />
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

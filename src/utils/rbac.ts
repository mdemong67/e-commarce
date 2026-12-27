import type { StaffPermissions, StaffPermissionAction, RoleDefinition, AdminProfile, StaffMember } from '../types';

export type RbacAction = 'view' | 'create' | 'edit' | 'delete' | 'export';

export const RBAC_ACTIONS: readonly RbacAction[] = ['view', 'create', 'edit', 'delete', 'export'] as const;

export const RBAC_ACTION_LABELS: Record<RbacAction, string> = {
  view: 'View',
  create: 'Create',
  edit: 'Edit',
  delete: 'Delete',
  export: 'Export',
};

export type RbacModuleKey =
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'orders'
  | 'stock'
  | 'customers'
  | 'coupons'
  | 'reviews'
  | 'courier'
  | 'payments'
  | 'marketing'
  | 'site_settings'
  | 'staff_roles';

export interface RbacModuleMeta {
  key: RbacModuleKey;
  label: string;
  description: string;
  group: 'Core' | 'Catalog & Inventory' | 'Sales & Fulfillment' | 'Engagement' | 'Administration';
}

export const RBAC_MODULES: readonly RbacModuleMeta[] = [
  { key: 'dashboard', label: 'Dashboard', description: 'KPI overview, sales charts & analytics reports', group: 'Core' },
  { key: 'products', label: 'Products', description: 'Products, brands & product attributes', group: 'Catalog & Inventory' },
  { key: 'categories', label: 'Categories', description: 'Store categories & display ordering', group: 'Catalog & Inventory' },
  { key: 'orders', label: 'Orders', description: 'Customer orders, abandoned carts & expenses', group: 'Sales & Fulfillment' },
  { key: 'stock', label: 'Stock', description: 'Inventory quantities, low-stock alerts & stock ledger', group: 'Catalog & Inventory' },
  { key: 'customers', label: 'Customers', description: 'Customer directory, blocked list & contact inbox', group: 'Engagement' },
  { key: 'coupons', label: 'Coupons', description: 'Discount codes, usage limits & free-shipping coupons', group: 'Engagement' },
  { key: 'reviews', label: 'Reviews', description: 'Product reviews & homepage review gallery', group: 'Engagement' },
  { key: 'courier', label: 'Courier', description: 'Steadfast, Pathao, CarryBee, RedX & consignments', group: 'Sales & Fulfillment' },
  { key: 'payments', label: 'Payments', description: 'COD, bKash, Nagad, Rocket, SSLCommerz & payment verification', group: 'Sales & Fulfillment' },
  { key: 'marketing', label: 'Marketing', description: 'Email/SMS/Telegram campaigns, banners, pages & tracking pixels', group: 'Engagement' },
  { key: 'site_settings', label: 'Site Settings', description: 'Store configuration, shipping zones & system tools', group: 'Administration' },
  { key: 'staff_roles', label: 'Staff & Roles', description: 'Staff accounts, RBAC roles, permissions & audit logs', group: 'Administration' },
] as const;

export const RBAC_MODULE_KEYS: readonly RbacModuleKey[] = RBAC_MODULES.map((m) => m.key);

// Map legacy module labels/keys to canonical RbacModuleKey
const LEGACY_MODULE_MAP: Record<string, RbacModuleKey> = {
  dashboard: 'dashboard',
  reports: 'dashboard',
  analytics: 'dashboard',
  products: 'products',
  catalog: 'products',
  brands: 'products',
  attributes: 'products',
  categories: 'categories',
  orders: 'orders',
  abandoned: 'orders',
  'abandoned-carts': 'orders',
  expenses: 'orders',
  stock: 'stock',
  inventory: 'stock',
  customers: 'customers',
  messages: 'customers',
  inbox: 'customers',
  coupons: 'coupons',
  reviews: 'reviews',
  courier: 'courier',
  payments: 'payments',
  marketing: 'marketing',
  tracking: 'marketing',
  content: 'marketing',
  banners: 'marketing',
  site_settings: 'site_settings',
  'site settings': 'site_settings',
  settings: 'site_settings',
  system: 'site_settings',
  'shipping-zones': 'site_settings',
  staff_roles: 'staff_roles',
  'staff & roles': 'staff_roles',
  staff: 'staff_roles',
  roles: 'staff_roles',
};

export function normalizeModuleKey(raw: string): RbacModuleKey | null {
  const clean = String(raw || '').trim().toLowerCase();
  if ((RBAC_MODULE_KEYS as readonly string[]).includes(clean)) {
    return clean as RbacModuleKey;
  }
  return LEGACY_MODULE_MAP[clean] || null;
}

export function createActionSet(partial?: Partial<StaffPermissionAction>): StaffPermissionAction {
  return {
    view: Boolean(partial?.view),
    create: Boolean(partial?.create),
    edit: Boolean(partial?.edit),
    delete: Boolean(partial?.delete),
    export: Boolean(partial?.export),
  };
}

export function createEmptyPermissions(): StaffPermissions {
  const perms: StaffPermissions = {};
  for (const key of RBAC_MODULE_KEYS) {
    perms[key] = createActionSet();
  }
  return perms;
}

export function createFullPermissions(): StaffPermissions {
  const perms: StaffPermissions = {};
  for (const key of RBAC_MODULE_KEYS) {
    perms[key] = { view: true, create: true, edit: true, delete: true, export: true };
  }
  return perms;
}

export function normalizePermissions(raw?: StaffPermissions | Record<string, any> | null): StaffPermissions {
  const normalized = createEmptyPermissions();
  if (!raw || typeof raw !== 'object') return normalized;

  for (const [key, val] of Object.entries(raw)) {
    const mod = normalizeModuleKey(key);
    if (!mod || !val || typeof val !== 'object') continue;
    normalized[mod] = {
      view: Boolean(normalized[mod].view || val.view),
      create: Boolean(normalized[mod].create || val.create),
      edit: Boolean(normalized[mod].edit || val.edit),
      delete: Boolean(normalized[mod].delete || val.delete),
      export: Boolean(normalized[mod].export || val.export),
    };
  }
  return normalized;
}

export function normalizeRoleName(role?: string): string {
  const clean = String(role || '').trim();
  if (!clean) return 'Order Handler';
  const lower = clean.toLowerCase();
  if (lower === 'owner' || lower === 'super admin' || lower === 'super_admin' || lower === 'superadmin') {
    return 'Super Admin';
  }
  if (lower === 'inventory staff' || lower === 'inventory manager' || lower === 'inventory_manager') {
    return 'Inventory Manager';
  }
  if (lower === 'order handler' || lower === 'order_handler') {
    return 'Order Handler';
  }
  if (lower === 'admin') return 'Admin';
  if (lower === 'manager') return 'Manager';
  if (lower === 'marketing') return 'Marketing';
  if (lower === 'support') return 'Support';
  return clean;
}

export function normalizeStaffStatus(status?: string): 'Active' | 'Inactive' | 'Suspended' {
  const lower = String(status || 'Active').trim().toLowerCase();
  if (lower === 'suspended') return 'Suspended';
  if (lower === 'inactive' || lower === 'disabled') return 'Inactive';
  return 'Active';
}

export function isSuperAdminUser(user?: Partial<AdminProfile & StaffMember> | null): boolean {
  if (!user) return false;
  if ((user as any).isSuperAdmin === true) return true;
  if (user.id === 'owner' || user.id === 'staff-owner-1') return true;
  const norm = normalizeRoleName(user.role);
  return norm === 'Super Admin';
}

const buildRolePermissions = (overrides: Partial<Record<RbacModuleKey, Partial<StaffPermissionAction>>>): StaffPermissions => {
  const base = createEmptyPermissions();
  for (const [mod, actions] of Object.entries(overrides)) {
    base[mod as RbacModuleKey] = createActionSet(actions);
  }
  return base;
};

export const DEFAULT_ROLES: RoleDefinition[] = [
  {
    id: 'role-super-admin',
    name: 'Super Admin',
    slug: 'super_admin',
    description: 'Unrestricted full access to all store modules, security settings, and staff/role administration. Cannot be deleted or locked out.',
    color: 'purple',
    hierarchyLevel: 100,
    isSystem: true,
    isProtected: true,
    permissions: createFullPermissions(),
  },
  {
    id: 'role-admin',
    name: 'Admin',
    slug: 'admin',
    description: 'Full store operations and management of lower-level staff and roles. Cannot delete Super Admin or modify system-protected roles.',
    color: 'danger',
    hierarchyLevel: 80,
    isSystem: true,
    isProtected: false,
    permissions: {
      ...createFullPermissions(),
      site_settings: { view: true, create: true, edit: true, delete: false, export: true },
      staff_roles: { view: true, create: true, edit: true, delete: false, export: true },
    },
  },
  {
    id: 'role-manager',
    name: 'Manager',
    slug: 'manager',
    description: 'Day-to-day e-commerce operations across catalog, orders, stock, customers, coupons, reviews, courier, and marketing.',
    color: 'info',
    hierarchyLevel: 60,
    isSystem: true,
    isProtected: false,
    permissions: buildRolePermissions({
      dashboard: { view: true, export: true },
      products: { view: true, create: true, edit: true, delete: true, export: true },
      categories: { view: true, create: true, edit: true, delete: true, export: true },
      orders: { view: true, create: true, edit: true, delete: false, export: true },
      stock: { view: true, create: true, edit: true, delete: false, export: true },
      customers: { view: true, create: true, edit: true, delete: false, export: true },
      coupons: { view: true, create: true, edit: true, delete: true, export: true },
      reviews: { view: true, create: true, edit: true, delete: true, export: true },
      courier: { view: true, create: true, edit: true, delete: false, export: true },
      payments: { view: true, export: true },
      marketing: { view: true, create: true, edit: true, delete: false, export: true },
      site_settings: { view: true },
      staff_roles: {},
    }),
  },
  {
    id: 'role-order-handler',
    name: 'Order Handler',
    slug: 'order_handler',
    description: 'Processes orders, updates fulfillment statuses, dispatches courier parcels, and checks payment/customer details.',
    color: 'warning',
    hierarchyLevel: 40,
    isSystem: true,
    isProtected: false,
    permissions: buildRolePermissions({
      dashboard: { view: true },
      orders: { view: true, create: true, edit: true, delete: false, export: true },
      courier: { view: true, create: true, edit: true, delete: false, export: true },
      customers: { view: true },
      payments: { view: true },
    }),
  },
  {
    id: 'role-inventory-manager',
    name: 'Inventory Manager',
    slug: 'inventory_manager',
    description: 'Manages products, categories, stock adjustments, and inventory replenishment without access to financial or staff settings.',
    color: 'success',
    hierarchyLevel: 40,
    isSystem: true,
    isProtected: false,
    permissions: buildRolePermissions({
      dashboard: { view: true },
      products: { view: true, create: true, edit: true, delete: false, export: true },
      categories: { view: true, create: true, edit: true, delete: false, export: true },
      stock: { view: true, create: true, edit: true, delete: false, export: true },
    }),
  },
  {
    id: 'role-marketing',
    name: 'Marketing',
    slug: 'marketing',
    description: 'Creates and manages coupons, marketing campaigns, storefront banners, content pages, pixels, and customer reviews.',
    color: 'info',
    hierarchyLevel: 30,
    isSystem: true,
    isProtected: false,
    permissions: buildRolePermissions({
      dashboard: { view: true, export: true },
      products: { view: true },
      categories: { view: true },
      coupons: { view: true, create: true, edit: true, delete: true, export: true },
      reviews: { view: true, edit: true, export: true },
      marketing: { view: true, create: true, edit: true, delete: true, export: true },
    }),
  },
  {
    id: 'role-support',
    name: 'Support',
    slug: 'support',
    description: 'Assists customers by viewing and annotating orders, answering inbox messages, and moderating reviews.',
    color: 'neutral',
    hierarchyLevel: 20,
    isSystem: true,
    isProtected: false,
    permissions: buildRolePermissions({
      dashboard: { view: true },
      orders: { view: true, edit: true, export: true },
      customers: { view: true, edit: true, export: true },
      reviews: { view: true, edit: true },
      courier: { view: true },
    }),
  },
];

export function findRoleDefinition(
  roles: RoleDefinition[] | undefined,
  roleNameOrId?: string
): RoleDefinition | undefined {
  const list = roles && roles.length > 0 ? roles : DEFAULT_ROLES;
  if (!roleNameOrId) return undefined;
  const clean = String(roleNameOrId).trim();
  const lower = clean.toLowerCase();
  const normName = normalizeRoleName(clean).toLowerCase();

  return (
    list.find((r) => r.id === clean) ||
    list.find((r) => r.slug.toLowerCase() === lower) ||
    list.find((r) => r.name.toLowerCase() === lower) ||
    list.find((r) => r.name.toLowerCase() === normName)
  );
}

export function getDefaultPermissionsForRole(roleNameOrId: string, roles?: RoleDefinition[]): StaffPermissions {
  const found = findRoleDefinition(roles, roleNameOrId);
  if (found) {
    return found.isProtected ? createFullPermissions() : normalizePermissions(found.permissions);
  }
  return createEmptyPermissions();
}

export function getRoleHierarchyLevel(roleNameOrId: string, roles?: RoleDefinition[]): number {
  if (normalizeRoleName(roleNameOrId) === 'Super Admin') return 100;
  const found = findRoleDefinition(roles, roleNameOrId);
  return found ? Number(found.hierarchyLevel) || 10 : 10;
}

export function resolveEffectivePermissions(
  rolePermissions?: StaffPermissions | null,
  customPermissions?: StaffPermissions | null,
  isSuperAdmin = false
): StaffPermissions {
  if (isSuperAdmin) return createFullPermissions();
  if (customPermissions && Object.keys(customPermissions).length > 0) {
    return normalizePermissions(customPermissions);
  }
  return normalizePermissions(rolePermissions);
}

export function hasPermission(
  user: Partial<AdminProfile & StaffMember & { isSuperAdmin?: boolean }> | null | undefined,
  module: RbacModuleKey,
  action: RbacAction = 'view'
): boolean {
  if (!user) return false;
  if (isSuperAdminUser(user)) return true;

  const normalized = normalizePermissions(user.permissions);
  return Boolean(normalized[module]?.[action]);
}

// Map every AdminSubTab route to its required { module, action }
export function getSubTabPermission(subTab: string): { module: RbacModuleKey; action: RbacAction } | null {
  const tab = String(subTab || '').toLowerCase();
  switch (tab) {
    case 'profile':
      return null; // Any authenticated admin/staff can view their own profile
    case 'dashboard':
    case 'reports':
    case 'analytics':
      return { module: 'dashboard', action: 'view' };
    case 'orders':
    case 'order-detail':
    case 'abandoned-carts':
    case 'abandoned':
    case 'expenses':
    case 'expense':
      return { module: 'orders', action: 'view' };
    case 'add-expense':
      return { module: 'orders', action: 'create' };
    case 'catalog':
    case 'products':
    case 'brands':
    case 'attributes':
      return { module: 'products', action: 'view' };
    case 'add-product':
      return { module: 'products', action: 'create' };
    case 'categories':
      return { module: 'categories', action: 'view' };
    case 'inventory':
    case 'stock':
      return { module: 'stock', action: 'view' };
    case 'customers':
    case 'messages':
    case 'inbox':
      return { module: 'customers', action: 'view' };
    case 'coupons':
      return { module: 'coupons', action: 'view' };
    case 'reviews':
    case 'product-reviews':
    case 'homepage-reviews':
      return { module: 'reviews', action: 'view' };
    case 'courier':
    case 'courier-steadfast':
    case 'courier-pathao':
    case 'courier-carrybee':
    case 'courier-redx':
      return { module: 'courier', action: 'view' };
    case 'payments':
    case 'payment-cod':
    case 'payment-bkash':
    case 'payment-nagad':
    case 'payment-rocket':
    case 'payment-sslcommerz':
      return { module: 'payments', action: 'view' };
    case 'marketing':
    case 'tracking':
    case 'content':
    case 'banners':
    case 'about-us':
      return { module: 'marketing', action: 'view' };
    case 'settings':
    case 'fraud-guard':
    case 'shipping-zones':
    case 'system':
    case 'guide':
      return { module: 'site_settings', action: 'view' };
    case 'staff':
      return { module: 'staff_roles', action: 'view' };
    default:
      return { module: 'dashboard', action: 'view' };
  }
}

export function canAccessSubTab(
  user: Partial<AdminProfile & StaffMember & { isSuperAdmin?: boolean }> | null | undefined,
  subTab: string
): boolean {
  if (!user) return false;
  if (isSuperAdminUser(user)) return true;
  const req = getSubTabPermission(subTab);
  if (!req) return true;
  return hasPermission(user, req.module, req.action);
}

const ORDERED_LANDING_TABS: Array<{ tab: string; module: RbacModuleKey; action: RbacAction }> = [
  { tab: 'dashboard', module: 'dashboard', action: 'view' },
  { tab: 'orders', module: 'orders', action: 'view' },
  { tab: 'products', module: 'products', action: 'view' },
  { tab: 'categories', module: 'categories', action: 'view' },
  { tab: 'inventory', module: 'stock', action: 'view' },
  { tab: 'customers', module: 'customers', action: 'view' },
  { tab: 'coupons', module: 'coupons', action: 'view' },
  { tab: 'product-reviews', module: 'reviews', action: 'view' },
  { tab: 'courier-steadfast', module: 'courier', action: 'view' },
  { tab: 'payment-cod', module: 'payments', action: 'view' },
  { tab: 'marketing', module: 'marketing', action: 'view' },
  { tab: 'settings', module: 'site_settings', action: 'view' },
  { tab: 'staff', module: 'staff_roles', action: 'view' },
];

export function getFirstPermittedSubTab(
  user: Partial<AdminProfile & StaffMember & { isSuperAdmin?: boolean }> | null | undefined
): string {
  if (!user || isSuperAdminUser(user)) return 'dashboard';
  for (const item of ORDERED_LANDING_TABS) {
    if (hasPermission(user, item.module, item.action)) {
      return item.tab;
    }
  }
  return 'profile';
}

export function countGrantedPermissions(perms?: StaffPermissions | null): { granted: number; total: number } {
  const normalized = normalizePermissions(perms);
  let granted = 0;
  const total = RBAC_MODULE_KEYS.length * RBAC_ACTIONS.length;
  for (const mod of RBAC_MODULE_KEYS) {
    for (const act of RBAC_ACTIONS) {
      if (normalized[mod]?.[act]) granted += 1;
    }
  }
  return { granted, total };
}

/**
 * Prevents privilege escalation: checks that actor does not grant any permission
 * they themselves do not hold (Super Admin is exempt).
 */
export function findEscalatedPermissions(
  actor: { isSuperAdmin?: boolean; permissions?: StaffPermissions },
  requested: StaffPermissions
): string[] {
  if (actor.isSuperAdmin) return [];
  const actorPerms = normalizePermissions(actor.permissions);
  const reqPerms = normalizePermissions(requested);
  const violations: string[] = [];

  for (const mod of RBAC_MODULE_KEYS) {
    for (const act of RBAC_ACTIONS) {
      if (reqPerms[mod][act] && !actorPerms[mod][act]) {
        violations.push(`${mod}:${act}`);
      }
    }
  }
  return violations;
}

export function slugifyRoleName(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

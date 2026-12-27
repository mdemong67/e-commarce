import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion } from 'motion/react';
import { useShop } from '../../context/ShopContext';
import { StaffMember, StaffPermissions, RoleDefinition, ActivityLog } from '../../types';
import { AdminDataTable, Column } from './common/AdminDataTable';
import { AdminModal } from './common/AdminModal';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import { AdminBadge, BadgeVariant } from './common/AdminBadge';
import {
  RBAC_MODULES,
  RBAC_ACTIONS,
  RBAC_ACTION_LABELS,
  DEFAULT_ROLES,
  RbacModuleKey,
  RbacAction,
  normalizePermissions,
  createEmptyPermissions,
  createFullPermissions,
  countGrantedPermissions,
  hasPermission,
  isSuperAdminUser,
  normalizeStaffStatus,
} from '../../utils/rbac';
import {
  Users,
  UserCheck,
  Shield,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Mail,
  Phone,
  Trash2,
  Edit2,
  Lock,
  LogOut,
  RefreshCw,
  Copy,
  Check,
  History,
  Plus,
  AlertCircle,
  Clock,
  Sparkles,
  CheckCircle2,
  UserX,
  ChevronDown,
} from 'lucide-react';
import { getApiUrl } from '../../utils/api';

type StaffTab = 'staff' | 'roles' | 'audit';

const ROLE_COLOR_OPTIONS: Array<{ value: BadgeVariant; label: string }> = [
  { value: 'purple', label: 'Purple' },
  { value: 'danger', label: 'Rose' },
  { value: 'info', label: 'Blue' },
  { value: 'warning', label: 'Amber' },
  { value: 'success', label: 'Emerald' },
  { value: 'neutral', label: 'Slate' },
];

function formatRelativeTime(dateStr?: string): string {
  if (!dateStr) return 'Never';
  try {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    if (isNaN(diffMs) || diffMs < 0) return 'Just now';
    const secs = Math.floor(diffMs / 1000);
    if (secs < 60) return 'Just now';
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return new Date(dateStr).toLocaleDateString('en-US', { timeZone: 'Asia/Dhaka' });
  } catch {
    return 'Never';
  }
}

function formatDhakaDateTime(dateStr?: string): string {
  if (!dateStr) return 'Never';
  try {
    return new Date(dateStr).toLocaleString('en-US', {
      timeZone: 'Asia/Dhaka',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Never';
  }
}

// Helper: Check if account belongs to store owner or is a reserved Super Admin account
// Store Owner / Super Admin is strictly isolated from employee staff directory
const isOwnerOrSuperAdminAccount = (
  s?: { id?: string; email?: string; role?: string; roleId?: string; isDeleted?: boolean } | null
): boolean => {
  if (!s) return true;
  if (s.isDeleted) return true;
  if (s.id === 'owner' || s.id === 'staff-owner-1') return true;
  const roleLower = (s.role || '').toLowerCase().trim();
  const roleIdLower = (s.roleId || '').toLowerCase().trim();
  if (roleLower === 'super admin' || roleIdLower === 'role-super-admin') return true;
  return false;
};

export const StaffManager: React.FC = () => {
  const { showToast, adminUser, can } = useShop();

  const [activeTab, setActiveTab] = useState<StaffTab>('staff');

  // Data States (Pre-initialized from sessionStorage only — never persist staff PII or audit logs in localStorage)
  const [staffList, setStaffList] = useState<StaffMember[]>(() => {
    try {
      localStorage.removeItem('uniqdrop_admin_staff_list');
      const saved = sessionStorage.getItem('uniqdrop_admin_staff_list');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((s: StaffMember) => !isOwnerOrSuperAdminAccount(s));
        }
      }
    } catch { }
    return [];
  });

  const [rolesList, setRolesList] = useState<RoleDefinition[]>(() => {
    try {
      localStorage.removeItem('uniqdrop_admin_roles_list');
      const saved = sessionStorage.getItem('uniqdrop_admin_roles_list');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch { }
    return DEFAULT_ROLES;
  });

  const [auditLogs, setAuditLogs] = useState<ActivityLog[]>(() => {
    try {
      localStorage.removeItem('uniqdrop_admin_audit_logs');
      const saved = sessionStorage.getItem('uniqdrop_admin_audit_logs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });

  // Loading & Error States (Never block UI with a loading skeleton if cached data exists!)
  const [isLoadingStaff, setIsLoadingStaff] = useState<boolean>(() => {
    try {
      const saved = sessionStorage.getItem('uniqdrop_admin_staff_list');
      return !saved || !JSON.parse(saved).length;
    } catch {
      return false;
    }
  });
  const [isLoadingRoles, setIsLoadingRoles] = useState<boolean>(false);
  const [isLoadingAudit, setIsLoadingAudit] = useState<boolean>(false);
  const [isRefreshingAny, setIsRefreshingAny] = useState<boolean>(false);

  const [staffError, setStaffError] = useState<string | null>(null);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);

  // Filters
  const [roleFilter, setRoleFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [auditModuleFilter, setAuditModuleFilter] = useState<string>('All');
  const [auditActionFilter, setAuditActionFilter] = useState<string>('All');

  // Staff Modal State
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [isSubmittingStaff, setIsSubmittingStaff] = useState(false);

  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formRoleId, setFormRoleId] = useState('role-order-handler');
  const [formStatus, setFormStatus] = useState<'Active' | 'Inactive' | 'Suspended'>('Active');
  const [formInviteMode, setFormInviteMode] = useState<'invite' | 'manual'>('invite');
  const [formPassword, setFormPassword] = useState('');
  const [formMustChangePass, setFormMustChangePass] = useState(true);
  const [formUseCustomPerms, setFormUseCustomPerms] = useState(false);
  const [formPermissions, setFormPermissions] = useState<StaffPermissions>(createEmptyPermissions());

  // Role Modal State
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null);
  const [isSubmittingRole, setIsSubmittingRole] = useState(false);
  const [roleFormName, setRoleFormName] = useState('');
  const [roleFormDesc, setRoleFormDesc] = useState('');
  const [roleFormColor, setRoleFormColor] = useState<BadgeVariant>('info');
  const [roleFormLevel, setRoleFormLevel] = useState<number>(35);
  const [roleFormPerms, setRoleFormPerms] = useState<StaffPermissions>(createEmptyPermissions());

  // Confirm & Credentials Dialogs
  const [deleteStaffTarget, setDeleteStaffTarget] = useState<StaffMember | null>(null);
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<RoleDefinition | null>(null);
  const [reassignRoleId, setReassignRoleId] = useState<string>('');
  const [resetPassTarget, setResetPassTarget] = useState<StaffMember | null>(null);
  const [forceLogoutTarget, setForceLogoutTarget] = useState<StaffMember | null>(null);
  const [credentialsDialog, setCredentialsDialog] = useState<{
    title: string;
    name: string;
    email: string;
    role: string;
    tempPassword: string;
    emailSent: boolean;
    emailWarning?: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [inspectAuditLog, setInspectAuditLog] = useState<ActivityLog | null>(null);

  const actorIsSuperAdmin = isSuperAdminUser(adminUser);
  const actorLevel = actorIsSuperAdmin ? 100 : (adminUser?.hierarchyLevel ?? 40);
  const canCreate = can('staff_roles', 'create');
  const canEdit = can('staff_roles', 'edit');
  const canDelete = can('staff_roles', 'delete');
  const canExport = can('staff_roles', 'export');

  // Fast background revalidation (Silent sync so refresh is instantaneous)
  const fetchStaff = useCallback(async (showBlockingSpinner = false) => {
    if (showBlockingSpinner) setIsLoadingStaff(true);
    setStaffError(null);
    try {
      const res = await fetch(getApiUrl('/api/admin/staff'));
      if (res.ok) {
        const data = await res.json();
        const cleanData = (Array.isArray(data) ? data : []).filter(
          (s: StaffMember) => !isOwnerOrSuperAdminAccount(s)
        );
        setStaffList(cleanData);
        try {
          sessionStorage.setItem('uniqdrop_admin_staff_list', JSON.stringify(cleanData));
        } catch { }
      } else {
        const err = await res.json().catch(() => ({}));
        setStaffError(err.error || `Failed to load staff (${res.status})`);
      }
    } catch {
      setStaffError('Unable to reach server. Please check your connection and retry.');
    } finally {
      setIsLoadingStaff(false);
    }
  }, []);

  const fetchRoles = useCallback(async (showBlockingSpinner = false) => {
    if (showBlockingSpinner) setIsLoadingRoles(true);
    setRolesError(null);
    try {
      const res = await fetch(getApiUrl('/api/admin/roles'));
      if (res.ok) {
        const data = await res.json();
        const cleanData = Array.isArray(data) && data.length > 0 ? data : DEFAULT_ROLES;
        setRolesList(cleanData);
        try {
          sessionStorage.setItem('uniqdrop_admin_roles_list', JSON.stringify(cleanData));
        } catch { }
      } else {
        const err = await res.json().catch(() => ({}));
        setRolesError(err.error || `Failed to load roles (${res.status})`);
      }
    } catch {
      setRolesError('Unable to load roles from server.');
    } finally {
      setIsLoadingRoles(false);
    }
  }, []);

  const fetchAuditLogs = useCallback(async (showBlockingSpinner = false) => {
    if (showBlockingSpinner) setIsLoadingAudit(true);
    setAuditError(null);
    try {
      const res = await fetch(getApiUrl('/api/admin/audit-logs'));
      if (res.ok) {
        const data = await res.json();
        const cleanData = Array.isArray(data) ? data : [];
        setAuditLogs(cleanData);
        try {
          sessionStorage.setItem('uniqdrop_admin_audit_logs', JSON.stringify(cleanData));
        } catch { }
      } else {
        const err = await res.json().catch(() => ({}));
        setAuditError(err.error || `Failed to load audit logs (${res.status})`);
      }
    } catch {
      setAuditError('Unable to load audit logs from server.');
    } finally {
      setIsLoadingAudit(false);
    }
  }, []);

  // Parallel instant background revalidation on mount
  useEffect(() => {
    fetchStaff(false);
    fetchRoles(false);
  }, [fetchStaff, fetchRoles]);

  useEffect(() => {
    if (activeTab === 'audit') {
      fetchAuditLogs(false);
    }
  }, [activeTab, fetchAuditLogs]);

  // Helper: can current actor manage a given staff row?
  const canManageStaffRow = (target: StaffMember): boolean => {
    if (!adminUser) return false;
    const isSelf =
      adminUser.id === target.id ||
      (adminUser.email && target.email && adminUser.email.toLowerCase() === target.email.toLowerCase());
    if (isSelf) return false;
    if (target.id === 'staff-owner-1') return false;
    if (actorIsSuperAdmin) return true;
    const targetLevel = target.hierarchyLevel ?? 10;
    return targetLevel < actorLevel;
  };

  // Assignable roles for dropdown (prevents privilege escalation; Super Admin is strictly reserved for the store owner)
  const assignableRoles = useMemo(() => {
    return rolesList.filter((r) => {
      if (r.slug === 'super_admin' || r.id === 'role-super-admin' || r.name.toLowerCase() === 'super admin') {
        return false;
      }
      if (actorIsSuperAdmin) return true;
      return !r.isProtected && r.hierarchyLevel < actorLevel;
    });
  }, [rolesList, actorIsSuperAdmin, actorLevel]);

  const roleMap = useMemo(() => {
    const map = new Map<string, RoleDefinition>();
    for (const r of rolesList) {
      map.set(r.id, r);
      map.set(r.name.toLowerCase(), r);
    }
    return map;
  }, [rolesList]);

  // KPI Metrics (Employees only — store owner and super admin accounts are strictly excluded)
  const stats = useMemo(() => {
    const employees = staffList.filter((s) => !isOwnerOrSuperAdminAccount(s));
    const total = employees.length;
    const active = employees.filter((s) => normalizeStaffStatus(s.status) === 'Active').length;
    const restricted = total - active;
    const customRolesCount = rolesList.filter((r) => !r.isSystem).length;
    return { total, active, restricted, rolesCount: rolesList.length, customRolesCount };
  }, [staffList, rolesList]);

  // Filtered staff (Employees directory only — root store owner is managed in Admin Profile)
  const filteredStaff = useMemo(() => {
    return staffList.filter((s) => {
      if (isOwnerOrSuperAdminAccount(s)) return false;
      if (roleFilter !== 'All' && s.role !== roleFilter && s.roleId !== roleFilter) return false;
      if (statusFilter !== 'All' && normalizeStaffStatus(s.status) !== statusFilter) return false;
      return true;
    });
  }, [staffList, roleFilter, statusFilter]);

  // Dynamic audit log filter options (merges standard labels with live DB values)
  const auditModuleOptions = useMemo(() => {
    const base = RBAC_MODULES.map((m) => m.label);
    const dynamic = auditLogs
      .map((l) => (l.module || '').trim())
      .filter((m) => Boolean(m));
    return Array.from(new Set([...base, ...dynamic]));
  }, [auditLogs]);

  const auditActionOptions = useMemo(() => {
    const known: Array<{ value: string; label: string }> = [
      { value: 'login', label: 'Login' },
      { value: 'logout', label: 'Logout' },
      { value: 'login_failed', label: 'Failed Login' },
      { value: 'login_blocked', label: 'Blocked Login' },
      { value: 'login_rate_limited', label: 'Rate Limited' },
      { value: 'staff_create', label: 'Staff Created' },
      { value: 'staff_update', label: 'Staff Updated' },
      { value: 'staff_delete', label: 'Staff Deleted' },
      { value: 'staff_export', label: 'Staff Exported' },
      { value: 'role_create', label: 'Role Created' },
      { value: 'role_update', label: 'Role Updated' },
      { value: 'role_delete', label: 'Role Deleted' },
      { value: 'role_change', label: 'Role Change' },
      { value: 'permission_change', label: 'Permission Change' },
      { value: 'status_change', label: 'Status Change' },
      { value: 'force_logout', label: 'Force Logout' },
      { value: 'password_reset', label: 'Password Reset' },
      { value: 'password_change', label: 'Password Change' },
      { value: 'profile_update', label: 'Profile Update' },
      { value: 'access_denied', label: 'Blocked 403' },
      { value: 'order_create', label: 'Order Created' },
      { value: 'order_update', label: 'Order Edits' },
      { value: 'order_status_update', label: 'Order Status Update' },
      { value: 'order_delete', label: 'Order Deletions' },
      { value: 'product_update', label: 'Product Edits' },
      { value: 'product_delete', label: 'Product Deletions' },
      { value: 'settings_update', label: 'Settings Update' },
    ];
    const seen = new Set(known.map((k) => k.value));
    const extras: Array<{ value: string; label: string }> = [];
    for (const l of auditLogs) {
      const val = (l.actionType || '').trim().toLowerCase();
      if (val && !seen.has(val)) {
        seen.add(val);
        extras.push({
          value: val,
          label: val.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        });
      }
    }
    return [...known, ...extras];
  }, [auditLogs]);

  // Filtered audit logs
  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((l) => {
      if (auditModuleFilter !== 'All' && (l.module || '').toLowerCase() !== auditModuleFilter.toLowerCase()) {
        return false;
      }
      if (auditActionFilter !== 'All' && (l.actionType || '').toLowerCase() !== auditActionFilter.toLowerCase()) {
        return false;
      }
      return true;
    });
  }, [auditLogs, auditModuleFilter, auditActionFilter]);

  // ------------------------------------------------------------------------
  // STAFF MODAL HANDLERS
  // ------------------------------------------------------------------------
  const openAddStaffModal = () => {
    const defaultRole = assignableRoles.find((r) => r.slug === 'order_handler') || assignableRoles[0] || rolesList[0];
    setEditingStaff(null);
    setFormName('');
    setFormEmail('');
    setFormPhone('');
    setFormRoleId(defaultRole?.id || 'role-order-handler');
    setFormStatus('Active');
    setFormInviteMode('invite');
    setFormPassword('');
    setFormMustChangePass(true);
    setFormUseCustomPerms(false);
    setFormPermissions(defaultRole ? normalizePermissions(defaultRole.permissions) : createEmptyPermissions());
    setIsStaffModalOpen(true);
  };

  const openEditStaffModal = (staff: StaffMember) => {
    const matchedRole = roleMap.get(staff.roleId || '') || roleMap.get(staff.role.toLowerCase());
    setEditingStaff(staff);
    setFormName(staff.name);
    setFormEmail(staff.email);
    setFormPhone(staff.phone || '');
    setFormRoleId(matchedRole?.id || staff.roleId || 'role-order-handler');
    setFormStatus(normalizeStaffStatus(staff.status));
    setFormInviteMode('manual');
    setFormPassword('');
    setFormMustChangePass(Boolean(staff.mustChangePassword));
    const hasCustom = Boolean(staff.customPermissions && Object.keys(staff.customPermissions).length > 0);
    setFormUseCustomPerms(hasCustom);
    setFormPermissions(normalizePermissions(staff.permissions));
    setIsStaffModalOpen(true);
  };

  const handleStaffRoleSelect = (newRoleId: string) => {
    setFormRoleId(newRoleId);
    const r = roleMap.get(newRoleId);
    if (r) {
      setFormPermissions(r.isProtected ? createFullPermissions() : normalizePermissions(r.permissions));
      setFormUseCustomPerms(false);
    }
  };

  const toggleMatrixPermission = (
    setter: React.Dispatch<React.SetStateAction<StaffPermissions>>,
    mod: RbacModuleKey,
    act: RbacAction
  ) => {
    if (!actorIsSuperAdmin && !hasPermission(adminUser, mod, act)) return;
    setter((prev) => {
      const norm = normalizePermissions(prev);
      const nextVal = !norm[mod][act];
      return {
        ...norm,
        [mod]: {
          ...norm[mod],
          [act]: nextVal,
          // Auto-enable view when granting create/edit/delete/export
          ...(act !== 'view' && nextVal ? { view: true } : {}),
        },
      };
    });
  };

  const toggleMatrixRow = (
    setter: React.Dispatch<React.SetStateAction<StaffPermissions>>,
    mod: RbacModuleKey
  ) => {
    setter((prev) => {
      const norm = normalizePermissions(prev);
      const allowedActions = RBAC_ACTIONS.filter((a) => actorIsSuperAdmin || hasPermission(adminUser, mod, a));
      const allChecked = allowedActions.length > 0 && allowedActions.every((a) => norm[mod][a]);
      const updatedMod = { ...norm[mod] };
      for (const a of allowedActions) {
        updatedMod[a] = !allChecked;
      }
      return { ...norm, [mod]: updatedMod };
    });
  };

  const toggleMatrixColumn = (
    setter: React.Dispatch<React.SetStateAction<StaffPermissions>>,
    act: RbacAction
  ) => {
    setter((prev) => {
      const norm = normalizePermissions(prev);
      const allowedMods = RBAC_MODULES.map((m) => m.key).filter((m) => actorIsSuperAdmin || hasPermission(adminUser, m, act));
      const allChecked = allowedMods.length > 0 && allowedMods.every((m) => norm[m][act]);
      const next: StaffPermissions = { ...norm };
      for (const m of allowedMods) {
        next[m] = {
          ...next[m],
          [act]: !allChecked,
          ...(act !== 'view' && !allChecked && (actorIsSuperAdmin || hasPermission(adminUser, m, 'view')) ? { view: true } : {}),
        };
      }
      return next;
    });
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formEmail.trim()) {
      showToast('Full name and email address are required.', 'error');
      return;
    }
    if (!editingStaff && formInviteMode === 'manual' && formPassword.trim().length < 8) {
      showToast('Password must be at least 8 characters long.', 'error');
      return;
    }
    if (editingStaff && formPassword.trim() && formPassword.trim().length < 8) {
      showToast('New password must be at least 8 characters long.', 'error');
      return;
    }

    const selectedRole = roleMap.get(formRoleId);
    setIsSubmittingStaff(true);
    try {
      const payload: Record<string, any> = {
        name: formName.trim(),
        email: formEmail.trim().toLowerCase(),
        phone: formPhone.trim(),
        roleId: formRoleId,
        role: selectedRole?.name || undefined,
        status: formStatus,
        useCustomPermissions: formUseCustomPerms,
        permissions: formUseCustomPerms ? formPermissions : undefined,
      };

      if (!editingStaff) {
        if (formInviteMode === 'invite') {
          payload.sendInvite = true;
          payload.mustChangePassword = true;
        } else {
          payload.sendInvite = false;
          payload.password = formPassword.trim();
          payload.mustChangePassword = formMustChangePass;
        }
      } else if (formPassword.trim()) {
        payload.password = formPassword.trim();
        payload.mustChangePassword = formMustChangePass;
      }

      const url = editingStaff ? getApiUrl(`/api/admin/staff/${editingStaff.id}`) : getApiUrl('/api/admin/staff');
      const method = editingStaff ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setIsStaffModalOpen(false);
        fetchStaff();
        fetchRoles();

        if (!editingStaff && data.temporaryPassword) {
          setCredentialsDialog({
            title: 'Staff Invitation Ready',
            name: data.name,
            email: data.email,
            role: data.role,
            tempPassword: data.temporaryPassword,
            emailSent: Boolean(data.emailSent),
            emailWarning: data.emailWarning,
          });
          setCopiedCreds(false);
        } else {
          showToast(
            editingStaff
              ? data.forcedLogout
                ? 'Staff updated. Active sessions were logged out for security.'
                : 'Staff member updated successfully.'
              : 'Staff account created successfully.',
            'success'
          );
        }
      } else {
        showToast(data.error || 'Failed to save staff member.', 'error');
      }
    } catch {
      showToast('Server communication error. Please try again.', 'error');
    } finally {
      setIsSubmittingStaff(false);
    }
  };

  const handleQuickStatusChange = async (staff: StaffMember, nextStatus: 'Active' | 'Inactive' | 'Suspended') => {
    if (!canEdit || !canManageStaffRow(staff)) return;
    try {
      const res = await fetch(getApiUrl(`/api/admin/staff/${staff.id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(
          nextStatus === 'Active'
            ? `${staff.name} activated.`
            : `${staff.name} marked ${nextStatus} and logged out immediately.`,
          'success'
        );
        fetchStaff();
      } else {
        showToast(data.error || 'Failed to update status.', 'error');
      }
    } catch {
      showToast('Network error updating status.', 'error');
    }
  };

  const handleResetPasswordConfirm = async () => {
    if (!resetPassTarget) return;
    try {
      const res = await fetch(getApiUrl(`/api/admin/staff/${resetPassTarget.id}/reset-password`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sendEmail: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.temporaryPassword) {
        setCredentialsDialog({
          title: 'Temporary Password Generated',
          name: resetPassTarget.name,
          email: resetPassTarget.email,
          role: resetPassTarget.role,
          tempPassword: data.temporaryPassword,
          emailSent: Boolean(data.emailSent),
          emailWarning: data.emailWarning,
        });
        setCopiedCreds(false);
        fetchStaff();
      } else {
        showToast(data.error || 'Failed to reset password.', 'error');
      }
    } catch {
      showToast('Server error resetting password.', 'error');
    } finally {
      setResetPassTarget(null);
    }
  };

  const handleForceLogoutConfirm = async () => {
    if (!forceLogoutTarget) return;
    try {
      const res = await fetch(getApiUrl(`/api/admin/staff/${forceLogoutTarget.id}/force-logout`), {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(data.message || `Forced logout for ${forceLogoutTarget.name}.`, 'success');
        fetchStaff();
      } else {
        showToast(data.error || 'Failed to force logout.', 'error');
      }
    } catch {
      showToast('Server error forcing logout.', 'error');
    } finally {
      setForceLogoutTarget(null);
    }
  };

  const handleDeleteStaffConfirm = async () => {
    if (!deleteStaffTarget) return;
    try {
      const res = await fetch(getApiUrl(`/api/admin/staff/${deleteStaffTarget.id}`), { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(`Staff member "${deleteStaffTarget.name}" removed.`, 'info');
        fetchStaff();
        fetchRoles();
      } else {
        showToast(data.error || 'Failed to delete staff member.', 'error');
      }
    } catch {
      showToast('Server connection error.', 'error');
    } finally {
      setDeleteStaffTarget(null);
    }
  };

  const handleExportStaffCsv = async () => {
    if (!canExport) return;
    try {
      const params = new URLSearchParams();
      if (roleFilter !== 'All') params.set('role', roleFilter);
      if (statusFilter !== 'All') params.set('status', statusFilter);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(getApiUrl(`/api/admin/staff/export${qs}`));
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Export permission denied.', 'error');
        return;
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `uniqdrop_staff_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Staff directory exported to CSV.', 'success');
    } catch {
      showToast('Failed to export staff directory.', 'error');
    }
  };

  const handleExportAuditCsv = async () => {
    if (!canExport) return;
    try {
      const params = new URLSearchParams();
      if (auditModuleFilter !== 'All') params.set('module', auditModuleFilter);
      if (auditActionFilter !== 'All') params.set('actionType', auditActionFilter);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(getApiUrl(`/api/admin/audit-logs/export${qs}`));
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Export permission denied.', 'error');
        return;
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `uniqdrop_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Audit logs exported to CSV.', 'success');
    } catch {
      showToast('Failed to export audit logs.', 'error');
    }
  };

  // ------------------------------------------------------------------------
  // ROLE MODAL HANDLERS
  // ------------------------------------------------------------------------
  const openCreateRoleModal = () => {
    setEditingRole(null);
    setRoleFormName('');
    setRoleFormDesc('');
    setRoleFormColor('info');
    setRoleFormLevel(Math.min(35, Math.max(10, actorLevel - 10)));
    setRoleFormPerms({
      ...createEmptyPermissions(),
      dashboard: { view: true, create: false, edit: false, delete: false, export: false },
    });
    setIsRoleModalOpen(true);
  };

  const openEditRoleModal = (role: RoleDefinition) => {
    setEditingRole(role);
    setRoleFormName(role.name);
    setRoleFormDesc(role.description || '');
    setRoleFormColor((role.color as BadgeVariant) || 'info');
    setRoleFormLevel(role.hierarchyLevel);
    setRoleFormPerms(role.isProtected ? createFullPermissions() : normalizePermissions(role.permissions));
    setIsRoleModalOpen(true);
  };

  const handleRoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleFormName.trim()) {
      showToast('Role name is required.', 'error');
      return;
    }

    setIsSubmittingRole(true);
    try {
      const url = editingRole ? getApiUrl(`/api/admin/roles/${editingRole.id}`) : getApiUrl('/api/admin/roles');
      const method = editingRole ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: roleFormName.trim(),
          description: roleFormDesc.trim(),
          color: roleFormColor,
          hierarchyLevel: roleFormLevel,
          permissions: roleFormPerms,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(
          editingRole
            ? `Role "${roleFormName}" updated. Affected staff sessions refreshed.`
            : `Custom role "${roleFormName}" created.`,
          'success'
        );
        setIsRoleModalOpen(false);
        fetchRoles();
        fetchStaff();
      } else {
        showToast(data.error || 'Failed to save role.', 'error');
      }
    } catch {
      showToast('Server error saving role.', 'error');
    } finally {
      setIsSubmittingRole(false);
    }
  };

  const handleDeleteRoleConfirm = async () => {
    if (!deleteRoleTarget) return;
    try {
      const qs = reassignRoleId ? `?reassignToRoleId=${encodeURIComponent(reassignRoleId)}` : '';
      const res = await fetch(getApiUrl(`/api/admin/roles/${deleteRoleTarget.id}${qs}`), {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reassignRoleId ? { reassignToRoleId: reassignRoleId } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(data.message || `Role "${deleteRoleTarget.name}" deleted.`, 'info');
        fetchRoles();
        fetchStaff();
      } else {
        showToast(data.error || 'Failed to delete role.', 'error');
      }
    } catch {
      showToast('Server error deleting role.', 'error');
    } finally {
      setDeleteRoleTarget(null);
      setReassignRoleId('');
    }
  };

  const handleCopyCredentials = async () => {
    if (!credentialsDialog) return;
    const text = `UniqDrop Admin Login\nURL: ${window.location.origin}/uniqdrop-admin\nEmail: ${credentialsDialog.email}\nRole: ${credentialsDialog.role}\nTemporary Password: ${credentialsDialog.tempPassword}`;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (!ok) throw new Error('Clipboard copy failed');
      }
      setCopiedCreds(true);
      showToast('Credentials copied to clipboard.', 'success');
      setTimeout(() => setCopiedCreds(false), 2500);
    } catch {
      showToast('Unable to copy automatically. Please select and copy the password manually.', 'error');
    }
  };

  // ------------------------------------------------------------------------
  // STAFF TABLE COLUMNS
  // ------------------------------------------------------------------------
  const staffColumns: Column<StaffMember>[] = [
    {
      key: 'name',
      header: 'Staff Member',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[200px]',
      render: (s) => {
        const isSelf =
          adminUser?.id === s.id ||
          (adminUser?.email && s.email.toLowerCase() === adminUser.email.toLowerCase());
        return (
          <div className="flex items-center gap-3 min-w-[200px]">
            {s.avatarUrl ? (
              <img src={s.avatarUrl} alt={s.name} className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0" />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-100 to-slate-200/80 border border-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0">
                {s.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm text-[14px] font-bold text-slate-900 truncate leading-tight">{s.name}</span>
                {isSelf && (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-md bg-blue-50 text-blue-600 border border-blue-200/70">
                    You
                  </span>
                )}
                {s.mustChangePassword && (
                  <span
                    className="text-[10px] font-semibold px-1.5 py-0.2 rounded-md bg-amber-50 text-amber-700 border border-amber-200/70"
                    title="Must set a new password on next login"
                  >
                    Temp Pass
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-0.5 mt-1 text-[11px] text-slate-500">
                <div className="flex items-center gap-1 truncate">
                  <Mail className="w-3 h-3 shrink-0 text-slate-400" />
                  <span className="truncate">{s.email}</span>
                </div>
                {s.phone && (
                  <div className="flex items-center gap-1 text-slate-500">
                    <Phone className="w-3 h-3 shrink-0 text-slate-400" />
                    <span>{s.phone}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'role',
      header: 'Role & Access',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[150px]',
      render: (s) => {
        const matchedRole = roleMap.get(s.roleId || '') || roleMap.get(s.role.toLowerCase());
        const variant = (matchedRole?.color as BadgeVariant) || 'neutral';
        const permCount = countGrantedPermissions(s.permissions);
        const hasCustom = Boolean(s.customPermissions && Object.keys(s.customPermissions).length > 0);
        return (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <AdminBadge variant={variant} dot>
                {s.role}
              </AdminBadge>
              {hasCustom && (
                <span className="text-[10px] font-semibold text-violet-600 bg-violet-50 border border-violet-200/70 px-1.5 py-0.2 rounded-md">
                  Custom
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400 font-medium">
              {permCount.granted}/{permCount.total} permissions
            </div>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[120px]',
      render: (s) => {
        const norm = normalizeStaffStatus(s.status);
        const canChange = canEdit && canManageStaffRow(s);
        const variant: BadgeVariant = norm === 'Active' ? 'success' : norm === 'Suspended' ? 'danger' : 'neutral';

        if (!canChange) {
          return (
            <AdminBadge variant={variant} dot>
              {norm}
            </AdminBadge>
          );
        }

        return (
          <select
            value={norm}
            onChange={(e) => handleQuickStatusChange(s, e.target.value as 'Active' | 'Inactive' | 'Suspended')}
            aria-label={`Change status for ${s.name}`}
            className={`text-[11px] font-bold px-2.5 py-1 rounded-full border cursor-pointer focus:outline-none transition-all ${norm === 'Active'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:border-emerald-300'
              : norm === 'Suspended'
                ? 'bg-rose-50 text-rose-700 border-rose-200 hover:border-rose-300'
                : 'bg-slate-100 text-slate-600 border-slate-200 hover:border-slate-300'
              }`}
          >
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="Suspended">Suspended</option>
          </select>
        );
      },
    },
    {
      key: 'lastActive',
      header: 'Last Active',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[150px]',
      render: (s) => {
        const activeTs = s.lastActive || s.lastLogin;
        const activeSessions = Number((s as any).activeSessionCount) || 0;
        return (
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              {activeSessions > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" title={`${activeSessions} active session(s)`} />
              )}
              <span>{formatRelativeTime(activeTs)}</span>
            </div>
            <div className="text-[11px] text-slate-400">{formatDhakaDateTime(activeTs)}</div>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 text-right whitespace-nowrap',
      render: (s) => {
        const manageable = canManageStaffRow(s);
        return (
          <div className="flex items-center justify-end gap-1">
            {canEdit && manageable && (
              <>
                <button
                  type="button"
                  onClick={() => openEditStaffModal(s)}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:bg-blue-50/70 hover:border-blue-200 cursor-pointer transition-colors"
                  title="Edit Staff & Permissions"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setResetPassTarget(s)}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-amber-600 hover:bg-amber-50 hover:border-amber-200 cursor-pointer transition-colors"
                  title="Reset Password & Force Logout"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setForceLogoutTarget(s)}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 hover:border-indigo-200 cursor-pointer transition-colors"
                  title="Force Logout All Active Sessions"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            {canDelete && manageable && s.id !== 'staff-owner-1' && (
              <button
                type="button"
                onClick={() => setDeleteStaffTarget(s)}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 cursor-pointer transition-colors"
                title="Delete Staff Member"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            {!manageable && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 px-2 py-1 rounded-lg bg-slate-50 border border-slate-100">
                <Lock className="w-3 h-3" /> Protected
              </span>
            )}
          </div>
        );
      },
    },
  ];

  // ------------------------------------------------------------------------
  // AUDIT LOG TABLE COLUMNS
  // ------------------------------------------------------------------------
  const auditColumns: Column<ActivityLog>[] = [
    {
      key: 'createdAt',
      header: 'Timestamp',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[170px]',
      render: (log) => (
        <div className="flex items-center gap-1.5 text-slate-600 font-medium text-[11px] whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>{formatDhakaDateTime(log.createdAt)}</span>
        </div>
      ),
    },
    {
      key: 'staffName',
      header: 'Actor',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[150px]',
      render: (log) => (
        <div className="flex items-center gap-2 whitespace-nowrap">
          <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center font-bold text-[10px] shrink-0">
            {(log.staffName || 'SY').slice(0, 2).toUpperCase()}
          </div>
          <div className="whitespace-nowrap">
            <span className="font-bold text-slate-900 block leading-tight whitespace-nowrap">{log.staffName}</span>
            {log.role && <span className="text-[10px] text-slate-400 whitespace-nowrap">{log.role}</span>}
          </div>
        </div>
      ),
    },
    {
      key: 'module',
      header: 'Module',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[130px]',
      render: (log) => <AdminBadge variant="info" className="whitespace-nowrap">{log.module}</AdminBadge>,
    },
    {
      key: 'action',
      header: 'Event / Action',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 min-w-[220px]',
      render: (log) => {
        const isDanger =
          log.actionType?.includes('delete') ||
          log.actionType === 'access_denied' ||
          log.actionType === 'login_failed' ||
          log.actionType === 'login_rate_limited';
        const isWarn =
          log.actionType === 'force_logout' ||
          log.actionType === 'password_reset' ||
          log.actionType === 'role_change' ||
          log.actionType === 'permission_change' ||
          log.actionType === 'status_change';
        return (
          <div className="space-y-0.5 max-w-md">
            <div className="flex items-center gap-1.5 flex-wrap">
              {log.actionType && (
                <AdminBadge variant={isDanger ? 'danger' : isWarn ? 'warning' : 'neutral'} size="sm" className="whitespace-nowrap">
                  {log.actionType.replace(/_/g, ' ')}
                </AdminBadge>
              )}
              <span className="font-semibold text-slate-900 whitespace-nowrap">{log.action}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setInspectAuditLog(log);
                }}
                className="text-[10px] text-blue-600 hover:text-blue-700 hover:underline font-semibold cursor-pointer shrink-0"
              >
                Inspect
              </button>
            </div>
            {log.details && Object.keys(log.details).length > 0 && (
              <p
                onClick={() => setInspectAuditLog(log)}
                className="text-[10px] text-slate-400 hover:text-slate-600 truncate font-mono cursor-pointer"
                title="Click to inspect full details"
              >
                {typeof log.details === 'object' ? JSON.stringify(log.details) : String(log.details)}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'ipAddress',
      header: 'IP Address',
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[120px]',
      render: (log) => (
        <span className="text-[11px] font-mono text-slate-500 bg-slate-50 px-2.5 py-0.5 rounded border border-slate-200/80 font-medium whitespace-nowrap">
          {log.ipAddress || 'Internal'}
        </span>
      ),
    },
  ];

  // Reusable Permission Matrix UI
  const renderPermissionMatrix = (
    perms: StaffPermissions,
    setter: React.Dispatch<React.SetStateAction<StaffPermissions>>,
    readOnly: boolean
  ) => {
    const normalized = normalizePermissions(perms);
    return (
      <div className="border border-slate-200/90 rounded-xl overflow-hidden bg-white shadow-2xs">
        <div className="overflow-x-auto max-h-[220px] sm:max-h-[260px] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[480px]">
            <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-semibold sticky top-0 z-10 text-[11px]">
              <tr>
                <th className="py-2 px-3 pl-3.5 font-bold text-slate-700">Module</th>
                <th className="py-2 px-1 text-center w-12 font-bold text-slate-700">All</th>
                {RBAC_ACTIONS.map((act) => (
                  <th key={act} className="py-2 px-1 text-center w-14">
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => toggleMatrixColumn(setter, act)}
                      className="hover:text-blue-600 disabled:hover:text-slate-600 cursor-pointer disabled:cursor-default"
                      title={readOnly ? undefined : `Toggle all "${RBAC_ACTION_LABELS[act]}" permissions`}
                    >
                      {RBAC_ACTION_LABELS[act]}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {RBAC_MODULES.map((mod) => {
                const modPerm = normalized[mod.key];
                const allowedActions = RBAC_ACTIONS.filter(
                  (a) => actorIsSuperAdmin || hasPermission(adminUser, mod.key, a)
                );
                const allRowChecked =
                  allowedActions.length > 0 && allowedActions.every((a) => Boolean(modPerm[a]));

                return (
                  <tr key={mod.key} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-2 px-3 pl-3.5">
                      <div className="font-semibold text-slate-800 text-xs">{mod.label}</div>
                    </td>
                    <td className="py-2 text-center">
                      <input
                        type="checkbox"
                        disabled={readOnly || allowedActions.length === 0}
                        checked={allRowChecked}
                        onChange={() => toggleMatrixRow(setter, mod.key)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        title={`Toggle all permissions for ${mod.label}`}
                      />
                    </td>
                    {RBAC_ACTIONS.map((act) => {
                      const actorHolds = actorIsSuperAdmin || hasPermission(adminUser, mod.key, act);
                      const isDisabled = readOnly || !actorHolds;
                      return (
                        <td key={act} className="py-2 text-center">
                          <input
                            type="checkbox"
                            disabled={isDisabled}
                            checked={Boolean(modPerm[act])}
                            onChange={() => toggleMatrixPermission(setter, mod.key, act)}
                            title={
                              !actorHolds
                                ? 'Cannot grant a permission you do not possess'
                                : `${mod.label}: ${RBAC_ACTION_LABELS[act]}`
                            }
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const selectedRoleForStaffModal = roleMap.get(formRoleId);
  const isEditingProtectedRole = Boolean(editingRole?.isProtected);
  const roleModalReadOnly =
    isEditingProtectedRole ||
    Boolean(editingRole && !actorIsSuperAdmin && editingRole.hierarchyLevel >= actorLevel) ||
    (!editingRole && !canCreate) ||
    (Boolean(editingRole) && !canEdit);

  return (
    <div className="space-y-6 w-full pb-8">
      {/* Top Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <UserCheck className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                Staff & Roles
              </h1>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-2.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsRefreshingAny(true);
              Promise.all([
                fetchStaff(false),
                fetchRoles(false),
                activeTab === 'audit' ? fetchAuditLogs(false) : Promise.resolve(),
              ]).finally(() => setIsRefreshingAny(false));
            }}
            className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 rounded-xl font-semibold text-[13px] transition-all cursor-pointer whitespace-nowrap shrink-0"
            title="Refresh Staff & Roles"
          >
            <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
              <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${isRefreshingAny ? 'animate-spin text-blue-600' : ''}`} />
            </span>
            <span className="inline-flex items-center leading-none">Refresh</span>
          </button>

          {activeTab === 'roles' && canCreate && (
            <button
              type="button"
              onClick={openCreateRoleModal}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="inline-flex items-center leading-none">Create Custom Role</span>
            </button>
          )}

          {activeTab !== 'roles' && canCreate && (
            <button
              type="button"
              onClick={openAddStaffModal}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="inline-flex items-center leading-none">Add Staff Member</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
            <Users className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[23px] sm:text-2xl font-bold text-slate-900 leading-none">{stats.total}</div>
            <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-1 leading-tight">Total Staff</div>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
            <CheckCircle2 className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[23px] sm:text-2xl font-bold text-slate-900 leading-none">{stats.active}</div>
            <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-1 leading-tight">Active Accounts</div>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shrink-0">
            <ShieldCheck className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[23px] sm:text-2xl font-bold text-slate-900 leading-none">{stats.rolesCount}</div>
            <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-1 leading-tight">
              Roles ({stats.customRolesCount} Custom)
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold shrink-0">
            <UserX className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[23px] sm:text-2xl font-bold text-slate-900 leading-none">{stats.restricted}</div>
            <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-1 leading-tight">Inactive / Suspended</div>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs - Match Marketing section design with smooth center-outward animated line */}
      <div className="border-b border-slate-200">
        <div className="flex items-end bg-[#eef2f6] px-1.5 pt-1.5 pb-0 rounded-t-xl sm:rounded-t-2xl select-none gap-1 sm:gap-1.5 w-full overflow-x-auto no-scrollbar -mb-[1px]">
          {[
            {
              id: 'staff' as const,
              label: 'Staff Directory',
              icon: Users,
              activeText: 'text-blue-700',
              activeIcon: 'text-blue-600',
              inactiveIcon: 'text-blue-500',
              barColor: 'bg-blue-600',
            },
            {
              id: 'roles' as const,
              label: 'Roles & Permissions',
              icon: Shield,
              activeText: 'text-violet-700',
              activeIcon: 'text-violet-600',
              inactiveIcon: 'text-violet-500',
              barColor: 'bg-violet-600',
            },
            {
              id: 'audit' as const,
              label: 'Audit Log',
              icon: History,
              activeText: 'text-indigo-700',
              activeIcon: 'text-indigo-600',
              inactiveIcon: 'text-indigo-500',
              barColor: 'bg-indigo-600',
            },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            const IconComponent = tab.icon;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center justify-center shrink-0 min-w-[110px] sm:min-w-[130px] h-[40px] sm:h-[43px] pb-1.5 px-3 sm:px-4 rounded-t-lg sm:rounded-t-xl transition-colors duration-150 cursor-pointer select-none ${isActive
                  ? 'bg-white text-slate-900 z-10'
                  : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-white/40'
                  }`}
              >
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <IconComponent
                    className={`w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0 ${isActive ? tab.activeIcon : tab.inactiveIcon
                      }`}
                  />
                  <span
                    className={`text-sm text-[14px] font-medium tracking-tight whitespace-nowrap ${isActive ? tab.activeText : 'text-slate-600'
                      }`}
                  >
                    {tab.label}
                  </span>
                </div>

                {/* Smooth horizontal line animation - absolutely positioned at bottom so text NEVER shifts */}
                {isActive && (
                  <div className="absolute bottom-1 left-0 right-0 flex justify-center pointer-events-none">
                    <motion.span
                      key={`accent-line-${tab.id}`}
                      initial={{ scaleX: 0, opacity: 0 }}
                      animate={{ scaleX: 1, opacity: 1 }}
                      transition={{
                        duration: 0.35,
                        ease: [0.19, 1, 0.22, 1],
                      }}
                      style={{ originX: 0.5 }}
                      className={`h-[3px] sm:h-[3.5px] w-[58%] sm:w-[64%] max-w-[82px] rounded-full ${tab.barColor}`}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ====================================================================
          TAB 1: STAFF DIRECTORY
      ==================================================================== */}
      {activeTab === 'staff' && (
        <div className="space-y-4">
          {staffError && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{staffError}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchStaff(true)}
                className="px-3.5 py-1.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-100 font-semibold text-rose-700 cursor-pointer self-start sm:self-auto"
              >
                Retry
              </button>
            </div>
          )}

          <AdminDataTable<StaffMember>
            columns={staffColumns}
            data={filteredStaff}
            keyExtractor={(s) => s.id}
            searchPlaceholder="Search staff by name, email, phone, or role..."
            searchableFields={['name', 'email', 'phone', 'role']}
            isLoading={isLoadingStaff}
            emptyMessage="No staff members match the selected filters."
            exportFileName="uniqdrop_staff_list.csv"
            canExport={canExport}
            onExportCsv={handleExportStaffCsv}
            filters={
              <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
                <div className="relative shrink-0">
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className="h-10 w-[96px] xs:w-[108px] sm:w-auto appearance-none bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-2.5 sm:pl-3.5 pr-6 sm:pr-8 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all truncate"
                  >
                    <option value="All">All Roles</option>
                    {rolesList
                      .filter((r) => r.slug !== 'super_admin' && r.id !== 'role-super-admin' && !r.isProtected)
                      .map((r) => (
                        <option key={r.id} value={r.name}>
                          {r.name}
                        </option>
                      ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 sm:right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="relative shrink-0">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-10 w-auto appearance-none bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-3.5 pr-8 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            }
          />
        </div>
      )}

      {/* ====================================================================
          TAB 2: ROLES & PERMISSIONS
      ==================================================================== */}
      {activeTab === 'roles' && (
        <div className="space-y-4">
          {rolesError && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-rose-700">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{rolesError}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchRoles(true)}
                className="px-3.5 py-1.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-100 font-semibold text-rose-700 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {isLoadingRoles ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3 animate-pulse">
                  <div className="h-5 w-32 bg-slate-200 rounded-lg" />
                  <div className="h-3 w-full bg-slate-100 rounded" />
                  <div className="h-3 w-2/3 bg-slate-100 rounded" />
                  <div className="h-2 w-full bg-slate-100 rounded-full mt-4" />
                </div>
              ))}
            </div>
          ) : rolesList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-10 text-center space-y-2">
              <Shield className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No roles configured yet</p>
              <p className="text-xs text-slate-400">Create a custom role to define granular permissions.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {rolesList.map((role) => {
                const { granted, total } = countGrantedPermissions(role.permissions);
                const pct = Math.round((granted / Math.max(1, total)) * 100);
                const canEditThisRole =
                  canEdit && !role.isProtected && (actorIsSuperAdmin || role.hierarchyLevel < actorLevel);
                const canDeleteThisRole =
                  canDelete && !role.isProtected && !role.isSystem && (actorIsSuperAdmin || role.hierarchyLevel < actorLevel);

                return (
                  <div
                    key={role.id}
                    className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <AdminBadge variant={(role.color as BadgeVariant) || 'neutral'} dot>
                              {role.name}
                            </AdminBadge>
                            <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                              Level {role.hierarchyLevel}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-semibold">
                            {role.isProtected ? (
                              <span className="inline-flex items-center gap-1 text-violet-600">
                                <Lock className="w-3 h-3" /> System Protected
                              </span>
                            ) : role.isSystem ? (
                              <span>Default Role</span>
                            ) : (
                              <span className="text-blue-600">Custom Role</span>
                            )}
                            <span>•</span>
                            <span>{role.staffCount ?? 0} member{(role.staffCount ?? 0) === 1 ? '' : 's'}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditRoleModal(role)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:bg-blue-50/70 transition-colors cursor-pointer"
                            title={canEditThisRole ? 'Edit Role & Permissions' : 'View Role Permissions'}
                          >
                            {canEditThisRole ? <Edit2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          </button>
                          {canDeleteThisRole && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteRoleTarget(role);
                                const fallback = assignableRoles.find((r) => r.id !== role.id);
                                setReassignRoleId(fallback?.id || '');
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete Custom Role"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                        {role.description || 'Custom access profile configured for UniqDrop admin operations.'}
                      </p>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-500">Permission Coverage</span>
                        <span className="font-bold text-slate-800">
                          {granted}/{total} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${role.isProtected ? 'bg-violet-600' : pct >= 70 ? 'bg-blue-600' : 'bg-emerald-500'
                            }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 3: AUDIT LOG
      ==================================================================== */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          {auditError && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-rose-700">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{auditError}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchAuditLogs(true)}
                className="px-3.5 py-1.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-100 font-semibold text-rose-700 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          <AdminDataTable<ActivityLog>
            columns={auditColumns}
            data={filteredAuditLogs}
            keyExtractor={(l) => l.id}
            searchPlaceholder="Search audit logs by actor, role, action, or details..."
            searchableFields={['staffName', 'role', 'action', 'module', 'actionType']}
            isLoading={isLoadingAudit}
            emptyMessage="No audit log entries recorded yet."
            exportFileName="uniqdrop_audit_logs.csv"
            canExport={canExport}
            onExportCsv={handleExportAuditCsv}
            tableClassName="min-w-[850px]"
            filters={
              <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
                <div className="relative shrink-0">
                  <select
                    value={auditModuleFilter}
                    onChange={(e) => setAuditModuleFilter(e.target.value)}
                    className="h-10 w-auto appearance-none bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-3.5 pr-8 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
                  >
                    <option value="All">All Modules</option>
                    {auditModuleOptions.map((modLabel) => (
                      <option key={modLabel} value={modLabel}>
                        {modLabel}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="relative shrink-0">
                  <select
                    value={auditActionFilter}
                    onChange={(e) => setAuditActionFilter(e.target.value)}
                    className="h-10 w-auto appearance-none bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-3.5 pr-8 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
                  >
                    <option value="All">All Events</option>
                    {auditActionOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            }
          />
        </div>
      )}

      {/* ====================================================================
          MODAL: ADD / EDIT STAFF MEMBER
      ==================================================================== */}
      <AdminModal
        isOpen={isStaffModalOpen}
        onClose={() => setIsStaffModalOpen(false)}
        title={editingStaff ? `Edit Staff Member` : 'Add New Staff Member'}
        maxWidth="2xl"
        maxHeight="max-h-[75vh] sm:max-h-[82vh]"
        footer={
          <div className="flex items-center justify-end gap-2.5 w-full">
            <button
              type="button"
              disabled={isSubmittingStaff}
              onClick={() => setIsStaffModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="uniqdrop-staff-form"
              disabled={isSubmittingStaff}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isSubmittingStaff && (
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              )}
              <span>
                {editingStaff
                  ? 'Save Changes'
                  : formInviteMode === 'invite'
                    ? 'Create & Send Invite'
                    : 'Create Staff Account'}
              </span>
            </button>
          </div>
        }
      >
        <form id="uniqdrop-staff-form" onSubmit={handleStaffSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name *</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Tanvir Ahmed"
                className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address *</label>
              <input
                type="email"
                required
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                placeholder="staff@uniqdrop.shop"
                className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone Number</label>
              <input
                type="text"
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Assigned Role *</label>
              <div className="relative">
                <select
                  value={formRoleId}
                  onChange={(e) => handleStaffRoleSelect(e.target.value)}
                  className="w-full appearance-none bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl pl-3.5 pr-10 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none transition-all cursor-pointer"
                >
                  {assignableRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Account Status</label>
              <div className="relative">
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as 'Active' | 'Inactive' | 'Suspended')}
                  className="w-full appearance-none bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl pl-3.5 pr-10 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none transition-all cursor-pointer"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="Suspended">Suspended</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {!editingStaff ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Onboarding Method</label>
                <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl h-[42px] items-center">
                  <button
                    type="button"
                    onClick={() => setFormInviteMode('invite')}
                    className={`h-[34px] px-2 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                      formInviteMode === 'invite' ? 'bg-white text-blue-600' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Email Invite
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormInviteMode('manual')}
                    className={`h-[34px] px-2 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                      formInviteMode === 'manual' ? 'bg-white text-blue-600' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Set Password
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  New Password (optional)
                </label>
                <input
                  type="password"
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder="Leave blank to keep current"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all"
                />
              </div>
            )}
          </div>

          {!editingStaff && formInviteMode === 'manual' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center bg-slate-50 border border-slate-200/80 rounded-xl p-3 sm:p-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password (min 8 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder="Enter initial password"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none transition-all"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-1 sm:pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formMustChangePass}
                  onChange={(e) => setFormMustChangePass(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Require password change on first login</span>
              </label>
            </div>
          )}

          {!editingStaff && formInviteMode === 'invite' && (
            <div className="bg-blue-50/60 border border-blue-100 rounded-xl px-3.5 py-2 flex items-center gap-2 text-xs text-blue-700">
              <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>A secure temporary password will be auto-generated and emailed to the employee.</span>
            </div>
          )}

          {/* Granular Permission Matrix */}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
              <div>
                <h4 className="text-xs font-bold text-slate-900">
                  Module Permissions
                </h4>
                <p className="text-[11px] text-slate-400">
                  {selectedRoleForStaffModal?.isProtected
                    ? 'Super Admin holds full unrestricted access.'
                    : formUseCustomPerms
                      ? 'Custom override active for this staff member.'
                      : `Inheriting from "${selectedRoleForStaffModal?.name || 'Role'}".`}
                </p>
              </div>
              {!selectedRoleForStaffModal?.isProtected && (
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/70 px-2.5 py-1 rounded-lg cursor-pointer transition-colors self-start sm:self-auto">
                  <input
                    type="checkbox"
                    checked={formUseCustomPerms}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setFormUseCustomPerms(next);
                      if (!next && selectedRoleForStaffModal) {
                        setFormPermissions(normalizePermissions(selectedRoleForStaffModal.permissions));
                      }
                    }}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Customize permissions</span>
                </label>
              )}
            </div>

            {renderPermissionMatrix(
              formPermissions,
              setFormPermissions,
              Boolean(selectedRoleForStaffModal?.isProtected) || !formUseCustomPerms
            )}
          </div>
        </form>
      </AdminModal>

      {/* ====================================================================
          MODAL: CREATE / EDIT ROLE
      ==================================================================== */}
      <AdminModal
        isOpen={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
        title={
          editingRole
            ? roleModalReadOnly
              ? `Role: ${editingRole.name}`
              : `Edit Role: ${editingRole.name}`
            : 'Create Custom Role'
        }
        maxWidth="2xl"
        maxHeight="max-h-[75vh] sm:max-h-[82vh]"
        footer={
          <div className="flex items-center justify-end gap-2.5 w-full">
            <button
              type="button"
              onClick={() => setIsRoleModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs cursor-pointer transition-colors"
            >
              {roleModalReadOnly ? 'Close' : 'Cancel'}
            </button>
            {!roleModalReadOnly && (
              <button
                type="submit"
                form="uniqdrop-role-form"
                disabled={isSubmittingRole}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isSubmittingRole && (
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                <span>{editingRole ? 'Save Changes' : 'Create Role'}</span>
              </button>
            )}
          </div>
        }
      >
        <form id="uniqdrop-role-form" onSubmit={handleRoleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Role Name *</label>
              <input
                type="text"
                required
                disabled={roleModalReadOnly || Boolean(editingRole?.isSystem)}
                value={roleFormName}
                onChange={(e) => setRoleFormName(e.target.value)}
                placeholder="e.g. Fulfillment Lead, Finance Auditor"
                className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all disabled:bg-slate-50 disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Badge Color</label>
                <select
                  disabled={roleModalReadOnly}
                  value={roleFormColor}
                  onChange={(e) => setRoleFormColor(e.target.value as BadgeVariant)}
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none transition-all cursor-pointer disabled:bg-slate-50 disabled:opacity-60"
                >
                  {ROLE_COLOR_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Hierarchy (1–{actorIsSuperAdmin ? 99 : Math.max(1, actorLevel - 1)})
                </label>
                <input
                  type="number"
                  min={1}
                  max={actorIsSuperAdmin ? 99 : Math.max(1, actorLevel - 1)}
                  disabled={roleModalReadOnly || Boolean(editingRole?.isSystem)}
                  value={roleFormLevel}
                  onChange={(e) => setRoleFormLevel(Number(e.target.value))}
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none transition-all disabled:bg-slate-50 disabled:opacity-60"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Description</label>
              <input
                type="text"
                disabled={roleModalReadOnly}
                value={roleFormDesc}
                onChange={(e) => setRoleFormDesc(e.target.value)}
                placeholder="Briefly describe what this role is responsible for..."
                className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all disabled:bg-slate-50 disabled:opacity-60"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-900">
                Role Permissions
              </h4>
              {!roleModalReadOnly && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const viewOnly = createEmptyPermissions();
                      for (const m of RBAC_MODULES) {
                        if (actorIsSuperAdmin || hasPermission(adminUser, m.key, 'view')) {
                          viewOnly[m.key].view = true;
                        }
                      }
                      setRoleFormPerms(viewOnly);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium cursor-pointer transition-colors"
                  >
                    View Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoleFormPerms(createEmptyPermissions())}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium cursor-pointer transition-colors"
                  >
                    Clear All
                  </button>
                </div>
              )}
            </div>

            {renderPermissionMatrix(roleFormPerms, setRoleFormPerms, roleModalReadOnly)}
          </div>
        </form>
      </AdminModal>

      {/* ====================================================================
          MODAL: TEMPORARY PASSWORD / INVITE CREDENTIALS
      ==================================================================== */}
      <AdminModal
        isOpen={Boolean(credentialsDialog)}
        onClose={() => setCredentialsDialog(null)}
        title={credentialsDialog?.title || 'Staff Credentials'}
        subtitle="Share these sign-in credentials securely. The temporary password is shown only once."
        maxWidth="md"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={handleCopyCredentials}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs cursor-pointer"
            >
              {copiedCreds ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCreds ? 'Copied!' : 'Copy Credentials'}</span>
            </button>
            <button
              type="button"
              onClick={() => setCredentialsDialog(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs cursor-pointer"
            >
              Done
            </button>
          </div>
        }
      >
        {credentialsDialog && (
          <div className="space-y-4">
            <div
              className={`rounded-xl p-3 border text-xs flex items-start gap-2 ${credentialsDialog.emailSent
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
            >
              {credentialsDialog.emailSent ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <span>
                {credentialsDialog.emailSent
                  ? `An invitation email with login instructions was sent to ${credentialsDialog.email}.`
                  : `Email delivery skipped (${credentialsDialog.emailWarning || 'SMTP not configured'}). Copy and share the credentials below manually.`}
              </span>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Staff Member</span>
                <span className="font-bold text-slate-900">{credentialsDialog.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Email</span>
                <span className="font-semibold text-slate-900">{credentialsDialog.email}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Role</span>
                <span className="font-bold text-blue-600">{credentialsDialog.role}</span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                <span className="text-slate-500 font-semibold">Temporary Password</span>
                <code className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-mono font-bold text-slate-900 text-sm tracking-wide">
                  {credentialsDialog.tempPassword}
                </code>
              </div>
            </div>
          </div>
        )}
      </AdminModal>

      {/* Delete Staff Confirmation */}
      <AdminConfirmDialog
        isOpen={Boolean(deleteStaffTarget)}
        onClose={() => setDeleteStaffTarget(null)}
        onConfirm={handleDeleteStaffConfirm}
        title="Delete Staff Member?"
        message={`Remove "${deleteStaffTarget?.name}" (${deleteStaffTarget?.role})? Their active sessions will be immediately terminated and access permanently revoked.`}
        confirmText="Delete Staff Account"
      />

      {/* Reset Password Confirmation */}
      <AdminConfirmDialog
        isOpen={Boolean(resetPassTarget)}
        onClose={() => setResetPassTarget(null)}
        onConfirm={handleResetPasswordConfirm}
        title="Reset Staff Password?"
        message={`Generate a new temporary password for "${resetPassTarget?.name}"? All their current sessions will be logged out immediately and they must set a new password upon login.`}
        confirmText="Reset Password & Logout"
        variant="warning"
      />

      {/* Force Logout Confirmation */}
      <AdminConfirmDialog
        isOpen={Boolean(forceLogoutTarget)}
        onClose={() => setForceLogoutTarget(null)}
        onConfirm={handleForceLogoutConfirm}
        title="Force Logout Staff Member?"
        message={`Immediately invalidate all active sessions for "${forceLogoutTarget?.name}"? They will need to sign in again.`}
        confirmText="Force Logout Now"
        variant="warning"
      />

      {/* Delete Custom Role Modal (with optional staff reassignment) */}
      <AdminModal
        isOpen={Boolean(deleteRoleTarget)}
        onClose={() => {
          setDeleteRoleTarget(null);
          setReassignRoleId('');
        }}
        title={`Delete Custom Role: ${deleteRoleTarget?.name || ''}`}
        subtitle="Custom roles can be deleted once assigned staff are reassigned."
        maxWidth="md"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => {
                setDeleteRoleTarget(null);
                setReassignRoleId('');
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={Boolean((deleteRoleTarget?.staffCount ?? 0) > 0 && !reassignRoleId)}
              onClick={handleDeleteRoleConfirm}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Delete Role
            </button>
          </div>
        }
      >
        {deleteRoleTarget && (
          <div className="space-y-3 text-xs text-slate-600">
            <p>
              Are you sure you want to permanently delete the custom role{' '}
              <strong className="text-slate-900">{deleteRoleTarget.name}</strong>?
            </p>
            {(deleteRoleTarget.staffCount ?? 0) > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
                <p className="font-semibold text-amber-900">
                  {deleteRoleTarget.staffCount} staff member(s) currently hold this role. Select a replacement role:
                </p>
                <select
                  value={reassignRoleId}
                  onChange={(e) => setReassignRoleId(e.target.value)}
                  className="w-full bg-white border border-amber-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-800"
                >
                  {assignableRoles
                    .filter((r) => r.id !== deleteRoleTarget.id)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>
        )}
      </AdminModal>

      {/* Inspect Audit Log Modal */}
      {inspectAuditLog && (
        <AdminModal
          isOpen={Boolean(inspectAuditLog)}
          onClose={() => setInspectAuditLog(null)}
          title="Audit Log Record"
          subtitle={`Event ID: ${inspectAuditLog.id}`}
          maxWidth="lg"
          footer={
            <div className="flex justify-end w-full">
              <button
                type="button"
                onClick={() => setInspectAuditLog(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Timestamp</span>
                <p className="font-bold text-slate-800 mt-0.5">{formatDhakaDateTime(inspectAuditLog.createdAt)} (BDT)</p>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Actor</span>
                <p className="font-bold text-slate-800 mt-0.5">
                  {inspectAuditLog.staffName || 'System'} {inspectAuditLog.role ? `(${inspectAuditLog.role})` : ''}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Module / Event</span>
                <p className="font-bold text-blue-600 mt-0.5">
                  {inspectAuditLog.module || 'General'}
                  {inspectAuditLog.actionType ? ` • ${inspectAuditLog.actionType}` : ''}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Origin IP</span>
                <p className="font-mono text-slate-700 mt-0.5">{inspectAuditLog.ipAddress || 'Internal'}</p>
              </div>
              {inspectAuditLog.targetId && (
                <div className="col-span-2">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Target</span>
                  <p className="font-mono text-slate-700 mt-0.5">
                    {inspectAuditLog.targetType ? `${inspectAuditLog.targetType}: ` : ''}
                    {inspectAuditLog.targetId}
                  </p>
                </div>
              )}
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Action Summary
              </span>
              <div className="p-3 bg-white border border-slate-200 rounded-xl font-semibold text-slate-900">
                {inspectAuditLog.action}
              </div>
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Event Metadata & Payload
              </span>
              <pre className="p-3 bg-slate-900 text-emerald-400 rounded-xl font-mono text-[11px] overflow-x-auto max-h-60 leading-relaxed">
                {inspectAuditLog.details && Object.keys(inspectAuditLog.details).length > 0
                  ? typeof inspectAuditLog.details === 'object'
                    ? JSON.stringify(inspectAuditLog.details, null, 2)
                    : String(inspectAuditLog.details)
                  : 'No extra payload recorded.'}
              </pre>
            </div>
          </div>
        </AdminModal>
      )}
    </div>
  );
};

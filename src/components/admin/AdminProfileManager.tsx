import React, { useState, useEffect } from 'react';
import { useShop } from '../../context/ShopContext';
import { AdminProfile } from '../../types';
import { uploadImageToCdn } from '../../utils/imageUpload';
import { getApiUrl } from '../../utils/api';
import { isSuperAdminUser, countGrantedPermissions, RBAC_MODULES } from '../../utils/rbac';
import {
  User,
  Mail,
  Phone,
  Briefcase,
  Lock,
  Eye,
  EyeOff,
  Upload,
  Trash2,
  Check,
  Shield,
  KeyRound,
  ShieldCheck,
  ExternalLink,
  LogOut,
} from 'lucide-react';

interface AdminProfileManagerProps {
  onProfileUpdated?: (profile: AdminProfile) => void;
}

export const AdminProfileManager: React.FC<AdminProfileManagerProps> = ({ onProfileUpdated }) => {
  const { showToast, logoutAdmin, setActiveTab } = useShop();

  const [activeTab, setActiveTabState] = useState<'profile' | 'password' | 'security'>('profile');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Profile Form State (Session-scoped only; never read/write PII in localStorage)
  const [profile, setProfile] = useState<AdminProfile>(() => {
    try {
      localStorage.removeItem('uniqdrop_admin_user');
      const stored = sessionStorage.getItem('uniqdrop_admin_user');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && parsed.name) return parsed;
      }
    } catch {}
    return {
      id: 'owner',
      name: 'Store Owner',
      email: '',
      phone: '',
      role: 'Super Admin',
      designation: 'Super Admin',
      avatarUrl: '',
    };
  });

  const serializeProfileFields = (p: AdminProfile) =>
    JSON.stringify({
      name: p.name || '',
      email: p.email || '',
      phone: p.phone || '',
      designation: p.designation || '',
    });

  const [profileBaseline, setProfileBaseline] = useState<string>(() => serializeProfileFields(profile));
  const isProfileDirty = serializeProfileFields(profile) !== profileBaseline;

  // Password Form State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [isChangingPass, setIsChangingPass] = useState(false);

  // Fetch initial profile
  useEffect(() => {
    let isMounted = true;
    const fetchProfile = async () => {
      try {
        const res = await fetch(getApiUrl('/api/admin/profile'));
        if (res.ok) {
          const data = await res.json();
          if (isMounted && data) {
            const cleanProfile: AdminProfile = {
              id: data.id || 'owner',
              name: data.name || 'Store Owner',
              email: data.email || '',
              phone: data.phone || '',
              role: data.role || 'Super Admin',
              roleId: data.roleId,
              hierarchyLevel: data.hierarchyLevel,
              isSuperAdmin: data.isSuperAdmin,
              designation: data.designation || data.role || 'Super Admin',
              avatarUrl: data.avatarUrl || '',
              permissions: data.permissions,
              mustChangePassword: data.mustChangePassword,
              lastActive: data.lastActive,
            };
            setProfile(cleanProfile);
            setProfileBaseline(serializeProfileFields(cleanProfile));
            try {
              localStorage.removeItem('uniqdrop_admin_user');
              sessionStorage.setItem('uniqdrop_admin_user', JSON.stringify(cleanProfile));
            } catch {}
            if (onProfileUpdated) {
              onProfileUpdated(cleanProfile);
            }
          }
        }
      } catch (err) {
        console.error('Failed to load admin profile:', err);
      }
    };

    fetchProfile();
    return () => {
      isMounted = false;
    };
  }, []);

  // Handle Photo Upload
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      showToast('Image size exceeds 2 MB! Please choose a smaller photo.', 'error');
      return;
    }

    try {
      setIsUploading(true);
      showToast('Uploading profile photo...', 'info');
      const uploadedUrl = await uploadImageToCdn(file, 'uniqdrop_avatars');

      const updatedProfile = { ...profile, avatarUrl: uploadedUrl };
      setProfile(updatedProfile);

      // Auto-save avatar to server
      const res = await fetch(getApiUrl('/api/admin/profile'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedProfile),
      });

      if (res.ok) {
        const data = await res.json();
        const finalProfile = data.profile || updatedProfile;
        setProfile(finalProfile);
        try {
          localStorage.removeItem('uniqdrop_admin_user');
          sessionStorage.setItem('uniqdrop_admin_user', JSON.stringify(finalProfile));
        } catch {}
        if (onProfileUpdated) onProfileUpdated(finalProfile);
        showToast('Profile photo updated successfully!', 'success');
      } else {
        showToast('Failed to save avatar to profile', 'error');
      }
    } catch (err) {
      console.error('Failed to upload photo:', err);
      showToast('Error uploading photo. Please try again.', 'error');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  // Handle Remove Photo
  const handleRemovePhoto = async () => {
    try {
      setIsUploading(true);
      const updatedProfile = { ...profile, avatarUrl: '' };
      setProfile(updatedProfile);

      const res = await fetch(getApiUrl('/api/admin/profile'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedProfile),
      });

      if (res.ok) {
        try {
          localStorage.removeItem('uniqdrop_admin_user');
          sessionStorage.setItem('uniqdrop_admin_user', JSON.stringify(updatedProfile));
        } catch {}
        if (onProfileUpdated) onProfileUpdated(updatedProfile);
        showToast('Profile photo removed', 'info');
      }
    } catch (err) {
      showToast('Failed to remove photo', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  // Handle Profile Info Save
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile.name.trim() || !profile.email.trim()) {
      showToast('Full name and email address are required!', 'error');
      return;
    }

    try {
      setIsSaving(true);
      const res = await fetch(getApiUrl('/api/admin/profile'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });

      if (res.ok) {
        const data = await res.json();
        const saved = data.profile || profile;
        if (data.token) {
          try {
            sessionStorage.setItem('uniqdrop_admin_token', data.token);
          } catch {}
        }
        setProfile(saved);
        setProfileBaseline(serializeProfileFields(saved));
        try {
          localStorage.removeItem('uniqdrop_admin_user');
          sessionStorage.setItem('uniqdrop_admin_user', JSON.stringify(saved));
        } catch {}
        if (onProfileUpdated) onProfileUpdated(saved);
        showToast(
          data.token
            ? 'Profile & email updated! Other active sessions have been signed out.'
            : 'Profile information saved successfully!',
          'success'
        );
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to save profile', 'error');
      }
    } catch (err) {
      console.error('Error saving profile:', err);
      showToast('Network error while saving profile', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Password Change
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      showToast('Please enter your current password', 'error');
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      showToast('New password must be at least 8 characters long', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New password and confirm password do not match', 'error');
      return;
    }

    try {
      setIsChangingPass(true);
      const res = await fetch(getApiUrl('/api/admin/change-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.token) {
          try {
            sessionStorage.setItem('uniqdrop_admin_token', data.token);
          } catch {}
        }
        showToast('Password changed successfully! Other sessions have been signed out.', 'success');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        showToast(data.error || 'Failed to change password. Check current password.', 'error');
      }
    } catch (err) {
      console.error('Password change error:', err);
      showToast('Error updating password. Please try again.', 'error');
    } finally {
      setIsChangingPass(false);
    }
  };

  const userInitial = profile.name ? profile.name.charAt(0).toUpperCase() : 'A';

  return (
    <div className="max-w-4xl mx-auto w-full space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 pb-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Account Profile
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage your personal profile, credentials, and account security.
          </p>
        </div>
      </div>

      {/* Top Profile Summary Card */}
      <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-2xs relative overflow-hidden">
        {/* Subtle decorative glow */}
        <div className="absolute -top-16 -right-16 w-48 h-48 bg-gradient-to-br from-blue-100/40 via-indigo-50/30 to-transparent rounded-full blur-2xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 sm:gap-6 relative z-10">
          {/* Avatar with Live Status Dot */}
          <div className="relative shrink-0">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                className="w-20 h-20 sm:w-22 sm:h-22 rounded-full object-cover ring-4 ring-slate-100 shadow-sm bg-slate-100"
              />
            ) : (
              <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-2xl sm:text-3xl flex items-center justify-center shadow-sm ring-4 ring-slate-100">
                {userInitial}
              </div>
            )}
            <span
              className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white flex items-center justify-center"
              title="Account Active"
            />
          </div>

          {/* Details & Actions */}
          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight truncate">
                  {profile.name}
                </h2>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 border border-blue-100 text-[11px] font-semibold text-blue-600">
                  {profile.role || profile.designation || 'Owner'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 truncate">
                {profile.email}
              </p>
            </div>

            {/* Photo Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition-all active:scale-95 cursor-pointer disabled:opacity-50">
                <Upload className="w-3.5 h-3.5" />
                <span>{isUploading ? 'Uploading...' : 'Upload photo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handlePhotoUpload}
                  disabled={isUploading}
                  className="hidden"
                />
              </label>

              {profile.avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  disabled={isUploading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 font-normal text-xs border border-slate-200/60 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modern Segmented Navigation Tabs */}
      <div className="inline-flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200/70 w-full sm:w-auto overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTabState('profile')}
          className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'profile'
              ? 'bg-white text-slate-900'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <User className="w-3.5 h-3.5 shrink-0" />
          <span>Profile Info</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTabState('password')}
          className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'password'
              ? 'bg-white text-slate-900'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5 shrink-0" />
          <span>Change Password</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTabState('security')}
          className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'security'
              ? 'bg-white text-slate-900'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Security</span>
        </button>
      </div>

      {/* Tab 1: Profile Info (Personal Information) */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-2xs space-y-6 animate-in fade-in duration-150"
        >
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-bold text-slate-900 leading-tight flex items-center gap-2 flex-wrap">
              <span>Personal Information</span>
              {isProfileDirty && (
                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-semibold">
                  Unsaved changes
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Update your name, designation and contact details.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {/* Full Name */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  placeholder="Enter full name"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 font-medium transition-all"
                />
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Designation */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Designation / Title
              </label>
              <div className="relative">
                <input
                  type="text"
                  disabled={profile.id !== 'owner'}
                  value={profile.designation || ''}
                  onChange={(e) => setProfile({ ...profile, designation: e.target.value })}
                  placeholder="e.g. Admin, Store Owner, Manager"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                />
                <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
              {profile.id !== 'owner' && (
                <p className="text-[11px] text-slate-400 mt-1">Managed automatically by your assigned role.</p>
              )}
            </div>

            {/* Email Address */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Address <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={profile.email}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  placeholder="Enter email address"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 font-medium transition-all"
                />
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Phone Number */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Phone Number
              </label>
              <div className="relative">
                <input
                  type="tel"
                  value={profile.phone || ''}
                  onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                  placeholder="e.g. 01914575749"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 font-medium transition-all"
                />
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 flex items-center justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="relative inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {isProfileDirty && !isSaving && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white" aria-hidden="true" />
              )}
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                {isSaving ? (
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />
                )}
              </span>
              <span className="inline-flex items-center leading-none">Save Changes</span>
            </button>
          </div>
        </form>
      )}

      {/* Tab 2: Change Password */}
      {activeTab === 'password' && (
        <form
          onSubmit={handleChangePassword}
          className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-2xs space-y-6 animate-in fade-in duration-150"
        >
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-bold text-slate-900 leading-tight">
              Security & Password
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Ensure your account is using a secure, strong password to prevent unauthorized access.
            </p>
          </div>

          <div className="space-y-4 max-w-lg">
            {/* Current Password */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Current Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showCurrentPass ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-10 pr-10 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 font-medium transition-all"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass(!showCurrentPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 rounded-lg p-1 transition-colors cursor-pointer"
                >
                  {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* New Password */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                New Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showNewPass ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new strong password"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-10 pr-10 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 font-medium transition-all"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <button
                  type="button"
                  onClick={() => setShowNewPass(!showNewPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 rounded-lg p-1 transition-colors cursor-pointer"
                >
                  {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Confirm New Password */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Confirm New Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showConfirmPass ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-10 pr-10 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 font-medium transition-all"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass(!showConfirmPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 rounded-lg p-1 transition-colors cursor-pointer"
                >
                  {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 flex items-center justify-end">
            <button
              type="submit"
              disabled={isChangingPass}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition-all active:scale-95 cursor-pointer disabled:opacity-60"
            >
              {isChangingPass ? (
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              <span>Update Password</span>
            </button>
          </div>
        </form>
      )}

      {/* Tab 3: Security & Session Status */}
      {activeTab === 'security' && (
        <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-2xs space-y-6 animate-in fade-in duration-150">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-bold text-slate-900 leading-tight">
              Session & Access Security
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Details about your authenticated session and role privileges.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Account Type
              </span>
              <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600" />
                <span>{profile.role || 'Owner'} Account</span>
              </p>
              <p className="text-[11px] text-slate-500">
                {isSuperAdminUser(profile)
                  ? `Unrestricted Super Admin access across all ${RBAC_MODULES.length} store modules.`
                  : (() => {
                      const { granted, total } = countGrantedPermissions(profile.permissions);
                      return `Role-based access (${granted}/${total} permissions granted).`;
                    })()}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200/60 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                Session Status
              </span>
              <p className="text-sm font-bold text-emerald-900 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Active & Authenticated</span>
              </p>
              <p className="text-[11px] text-emerald-700">
                Protected via encrypted session tokens.
              </p>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Return to Storefront</span>
            </button>

            <button
              type="button"
              onClick={logoutAdmin}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-medium transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Admin Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

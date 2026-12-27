import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useShop } from '../../context/ShopContext';
import { LiveChatSettings, DEFAULT_LIVE_CHAT_SETTINGS } from '../../types';
import {
  validateAndNormalizeLiveChat,
  buildSafeWhatsAppUrl,
  buildSafePhoneUrl,
  buildSafeMessengerUrl,
  sanitizeLiveChatForDisplay,
} from '../../utils/liveChatValidation';
import {
  MessageCircle,
  Phone,
  ExternalLink,
  Check,
  X,
  Lock,
  AlertCircle,
  SlidersHorizontal,
  Eye,
} from 'lucide-react';

// Official WhatsApp Brand Digital Glyph (white speech-bubble outline + handset on #25D366 green)
const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path
      fill="currentColor"
      d="M16.004 3.2c-7.058 0-12.8 5.742-12.8 12.8 0 2.258.59 4.462 1.71 6.4L3.2 28.8l6.58-1.724a12.74 12.74 0 0 0 6.224 1.624h.006c7.058 0 12.8-5.742 12.8-12.8 0-3.42-1.332-6.634-3.75-9.052A12.716 12.716 0 0 0 16.004 3.2Zm0 23.338h-.004a10.6 10.6 0 0 1-5.406-1.48l-.388-.23-3.904 1.024 1.042-3.806-.252-.402a10.576 10.576 0 0 1-1.624-5.644c0-5.862 4.77-10.632 10.636-10.632 2.84 0 5.51 1.106 7.516 3.114a10.562 10.562 0 0 1 3.112 7.522c0 5.864-4.77 10.634-10.632 10.634Zm5.832-7.962c-.32-.16-1.892-.934-2.186-1.04-.292-.108-.506-.16-.72.16-.212.32-.824 1.04-1.01 1.254-.186.214-.374.24-.694.08-.32-.16-1.35-.498-2.572-1.586-.952-.85-1.594-1.898-1.78-2.218-.186-.32-.02-.494.14-.652.144-.144.32-.374.48-.56.16-.186.212-.32.32-.534.106-.214.054-.4-.026-.56-.08-.16-.72-1.734-.986-2.374-.26-.624-.524-.54-.72-.55l-.614-.01c-.214 0-.56.08-.854.4-.294.32-1.12 1.094-1.12 2.668 0 1.574 1.146 3.094 1.306 3.308.16.214 2.256 3.444 5.464 4.828.764.33 1.36.526 1.824.674.766.244 1.464.21 2.016.128.616-.092 1.892-.774 2.16-1.522.266-.746.266-1.386.186-1.52-.08-.134-.294-.214-.614-.374Z"
    />
  </svg>
);

const MessengerIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none">
    <path
      fill="currentColor"
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2C6.477 2 2 6.145 2 11.258c0 2.909 1.457 5.513 3.734 7.21V22l3.418-1.876c.905.251 1.861.388 2.848.388 5.523 0 10-4.145 10-9.254C22 6.145 17.523 2 12 2zm1.042 12.445l-2.584-2.756-5.042 2.756 5.542-5.885 2.65 2.756 4.976-2.756-5.542 5.885z"
    />
  </svg>
);

function buildInitialLiveChatState(raw?: LiveChatSettings): LiveChatSettings {
  if (raw && typeof raw === 'object') {
    return sanitizeLiveChatForDisplay(raw);
  }
  return { ...DEFAULT_LIVE_CHAT_SETTINGS };
}

export const LiveChatManager: React.FC = () => {
  const { settings, updateSettings, showToast, can } = useShop();
  const canEdit = can('site_settings', 'edit');
  const isDirtyRef = useRef(false);

  const [formData, setFormData] = useState<LiveChatSettings>(() =>
    buildInitialLiveChatState(settings?.liveChat)
  );
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(buildInitialLiveChatState(settings?.liveChat))
  );
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  // Sync from context only when user has no unsaved local edits
  useEffect(() => {
    if (settings?.liveChat && typeof settings.liveChat === 'object') {
      if (isDirtyRef.current) return;
      const normalized = buildInitialLiveChatState(settings.liveChat);
      setFormData(normalized);
      setSavedSnapshot(JSON.stringify(normalized));
    }
  }, [settings?.liveChat]);

  const hasUnsavedChanges = useMemo(() => {
    return JSON.stringify(formData) !== savedSnapshot;
  }, [formData, savedSnapshot]);

  // Sync dirty status with SettingsManager top Save button & warn before unloading tab
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('uniqdrop_settings_subtab_dirty', {
        detail: { tab: 'live-chat', dirty: hasUnsavedChanges && canEdit },
      })
    );
    if (!hasUnsavedChanges || !canEdit) {
      return () => {
        window.dispatchEvent(
          new CustomEvent('uniqdrop_settings_subtab_dirty', {
            detail: { tab: 'live-chat', dirty: false },
          })
        );
      };
    }
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.dispatchEvent(
        new CustomEvent('uniqdrop_settings_subtab_dirty', {
          detail: { tab: 'live-chat', dirty: false },
        })
      );
    };
  }, [hasUnsavedChanges, canEdit]);

  // Real-time validation using shared validator
  const validation = useMemo(() => validateAndNormalizeLiveChat(formData), [formData]);
  const errorByField = useMemo(() => {
    const map: Record<string, string> = {};
    for (const err of validation.errors) {
      if (!map[err.field]) map[err.field] = err.message;
    }
    return map;
  }, [validation.errors]);

  const safeWhatsappUrl = useMemo(
    () => buildSafeWhatsAppUrl(formData.whatsapp.phoneNumber, formData.whatsapp.prefilledMessage),
    [formData.whatsapp.phoneNumber, formData.whatsapp.prefilledMessage]
  );
  const safePhoneUrl = useMemo(
    () => buildSafePhoneUrl(formData.phoneCall.phoneNumber),
    [formData.phoneCall.phoneNumber]
  );
  const safeMessengerUrl = useMemo(
    () => buildSafeMessengerUrl(formData.messenger.pageUrlOrUsername),
    [formData.messenger.pageUrlOrUsername]
  );

  const activePreviewChannels = useMemo(() => {
    const list: Array<{ id: string; label: string; bg: string; icon: React.ReactNode }> = [];
    if (formData.messenger.enabled && safeMessengerUrl) {
      list.push({
        id: 'messenger',
        label: 'Messenger',
        bg: 'bg-gradient-to-tr from-[#0084FF] via-indigo-600 to-[#A824FF]',
        icon: <MessengerIcon className="w-4 h-4 text-white" />,
      });
    }
    if (formData.phoneCall.enabled && safePhoneUrl) {
      list.push({
        id: 'phone',
        label: formData.phoneCall.label?.trim() || 'Call Now',
        bg: 'bg-gradient-to-tr from-emerald-600 to-teal-500',
        icon: <Phone className="w-3.5 h-3.5 text-white" />,
      });
    }
    if (formData.whatsapp.enabled && safeWhatsappUrl) {
      list.push({
        id: 'whatsapp',
        label: 'WhatsApp',
        bg: 'bg-emerald-600',
        icon: <WhatsAppIcon className="w-5 h-5 text-white" />,
      });
    }
    return list;
  }, [
    formData.messenger.enabled,
    formData.phoneCall.enabled,
    formData.phoneCall.label,
    formData.whatsapp.enabled,
    safeMessengerUrl,
    safePhoneUrl,
    safeWhatsappUrl,
  ]);

  const handleSave = async () => {
    if (!canEdit) {
      showToast('Read-only access: you do not have permission to modify Live Chat settings.', 'error');
      return;
    }

    const check = validateAndNormalizeLiveChat(formData);
    if (!check.valid) {
      setShowValidationErrors(true);
      showToast(check.errors[0]?.message || 'Please fix the highlighted Live Chat validation errors.', 'error');
      return;
    }

    setShowValidationErrors(false);
    try {
      // ShopContext routes liveChat-only updates directly to PUT /api/settings/live-chat (single authoritative save)
      // and displays exact server validation/network errors once (no duplicate error toasts)
      const ok = await updateSettings(
        {
          liveChat: check.sanitized,
        },
        { silent: true }
      );
      if (ok) {
        isDirtyRef.current = false;
        setFormData(check.sanitized);
        setSavedSnapshot(JSON.stringify(check.sanitized));
        showToast('Live Chat Widget settings saved live!', 'success');
      }
    } catch {
      showToast('Error saving Live Chat settings', 'error');
    }
  };

  // Listen for the global Save Chat button in SettingsManager
  useEffect(() => {
    const handleGlobalSave = (e: Event) => {
      const customEvt = e as CustomEvent<{ onComplete?: () => void }>;
      handleSave().finally(() => {
        if (customEvt.detail && typeof customEvt.detail.onComplete === 'function') {
          customEvt.detail.onComplete();
        }
      });
    };

    window.addEventListener('uniqdrop_save_live_chat_settings', handleGlobalSave);
    return () => {
      window.removeEventListener('uniqdrop_save_live_chat_settings', handleGlobalSave);
    };
  }, [formData, canEdit]);

  const updateField = (updater: (prev: LiveChatSettings) => LiveChatSettings) => {
    if (!canEdit) return;
    isDirtyRef.current = true;
    setFormData(updater);
  };

  const getFieldError = (field: string) => {
    if (!errorByField[field]) return undefined;
    // Show error immediately if non-empty invalid input or after save attempt
    return showValidationErrors || true ? errorByField[field] : undefined;
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-8">
      {/* READ-ONLY RBAC BANNER */}
      {!canEdit && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 text-xs sm:text-sm font-medium">
          <Lock className="w-4 h-4 shrink-0 text-amber-600" />
          <span>Read-only access: You can view Live Chat Widget settings, but editing requires Site Settings edit permission.</span>
        </div>
      )}

      {/* 1. MASTER BANNER CARD */}
      <div className="rounded-2xl p-4 sm:p-6 bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-700 text-white shadow-sm border border-emerald-500/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0 border border-white/20 shadow-xs">
              <MessageCircle className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg text-[18px] font-bold tracking-tight text-white leading-tight">
                  Live Chat Widget
                </h3>
                {hasUnsavedChanges && canEdit && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/25 text-amber-50 border border-amber-300/40 text-xs font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
                    Unsaved changes
                  </span>
                )}
              </div>
              <p className="text-sm text-[14px] text-emerald-50/90 font-medium mt-1">
                Floating chat button on all storefront pages
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            <button
              type="button"
              role="switch"
              aria-checked={formData.enabled}
              disabled={!canEdit}
              onClick={() => updateField((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`flex items-center gap-2.5 select-none group focus:outline-none ${
                canEdit ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'
              }`}
            >
              <span
                className={`px-3 py-1 rounded-full text-sm text-[14px] font-medium tracking-wide uppercase flex items-center gap-1.5 transition-all ${
                  formData.enabled
                    ? 'bg-emerald-400/25 text-white border border-emerald-300/40 shadow-xs'
                    : 'bg-black/30 text-emerald-100/60 border border-white/10'
                }`}
              >
                <span className="relative flex h-2 w-2">
                  {formData.enabled && (
                    <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75"></span>
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      formData.enabled ? 'bg-emerald-300' : 'bg-slate-400'
                    }`}
                  ></span>
                </span>
                <span>{formData.enabled ? 'ENABLED' : 'DISABLED'}</span>
              </span>

              <div
                className={`relative w-14 h-7.5 rounded-full p-1 transition-all duration-200 ease-in-out shadow-inner flex items-center border ${
                  formData.enabled
                    ? 'bg-white border-white/90 shadow-[0_0_12px_rgba(255,255,255,0.25)]'
                    : 'bg-black/35 border-white/20'
                }`}
              >
                <div
                  className={`w-5.5 h-5.5 rounded-full transition-all duration-200 ease-in-out shadow-md flex items-center justify-center ${
                    formData.enabled
                      ? 'translate-x-6.5 bg-emerald-600 text-white'
                      : 'translate-x-0 bg-white text-slate-400'
                  }`}
                >
                  {formData.enabled ? (
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  ) : (
                    <X className="w-3 h-3 stroke-[2.5]" />
                  )}
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* 2. ALL EDITABLE SETTINGS WRAPPED IN RBAC FIELDSET */}
      <fieldset disabled={!canEdit} className="space-y-4 disabled:opacity-75 border-0 p-0 m-0 min-w-0">
        {/* CARD 1: WHATSAPP */}
        <div
          className={`bg-white rounded-2xl border transition-all p-4 sm:p-6 shadow-xs ${
            formData.whatsapp.enabled
              ? 'border-slate-200 hover:border-slate-300'
              : 'border-slate-200/80 opacity-75'
          }`}
        >
          <div className="flex items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <WhatsAppIcon className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <h4 className="text-base sm:text-[18px] font-bold text-slate-900 leading-tight">
                WhatsApp
              </h4>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {safeWhatsappUrl && (
                <a
                  href={safeWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-normal transition-all cursor-pointer"
                  title="Test WhatsApp Link in new tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Test</span>
                </a>
              )}
              <label className={`relative inline-flex items-center select-none ${canEdit ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                <input
                  type="checkbox"
                  checked={formData.whatsapp.enabled}
                  onChange={(e) =>
                    updateField((prev) => ({
                      ...prev,
                      whatsapp: { ...prev.whatsapp, enabled: e.target.checked },
                    }))
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              </label>
            </div>
          </div>

          <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                WhatsApp Number (with country code)
              </label>
              <input
                type="text"
                maxLength={30}
                placeholder="e.g. +88017XXXXXXXX"
                value={formData.whatsapp.phoneNumber}
                onChange={(e) =>
                  updateField((prev) => ({
                    ...prev,
                    whatsapp: { ...prev.whatsapp, phoneNumber: e.target.value },
                  }))
                }
                className={`w-full px-3.5 py-2.5 text-sm text-[14px] font-medium rounded-xl border bg-white focus:outline-none focus:ring-2 font-mono text-slate-800 ${
                  getFieldError('whatsapp.phoneNumber')
                    ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
                }`}
              />
              {getFieldError('whatsapp.phoneNumber') && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{getFieldError('whatsapp.phoneNumber')}</span>
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                Default Pre-filled Message (Optional)
              </label>
              <input
                type="text"
                maxLength={300}
                placeholder="Hello UniqDrop! I need assistance with an order."
                value={formData.whatsapp.prefilledMessage || ''}
                onChange={(e) =>
                  updateField((prev) => ({
                    ...prev,
                    whatsapp: { ...prev.whatsapp, prefilledMessage: e.target.value },
                  }))
                }
                className={`w-full px-3.5 py-2.5 text-sm text-[14px] font-medium rounded-xl border bg-white focus:outline-none focus:ring-2 text-slate-800 ${
                  getFieldError('whatsapp.prefilledMessage')
                    ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
                }`}
              />
              {getFieldError('whatsapp.prefilledMessage') && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{getFieldError('whatsapp.prefilledMessage')}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* CARD 2: PHONE CALL */}
        <div
          className={`bg-white rounded-2xl border transition-all p-4 sm:p-6 shadow-xs ${
            formData.phoneCall.enabled
              ? 'border-slate-200 hover:border-slate-300'
              : 'border-slate-200/80 opacity-75'
          }`}
        >
          <div className="flex items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-teal-500 text-white flex items-center justify-center shadow-xs shrink-0">
                <Phone className="w-5 h-5 fill-current" />
              </div>
              <h4 className="text-base sm:text-[18px] font-bold text-slate-900 leading-tight">
                Phone Call
              </h4>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {safePhoneUrl && (
                <a
                  href={safePhoneUrl}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-normal transition-all cursor-pointer"
                  title="Test Phone Call protocol"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Test</span>
                </a>
              )}
              <label className={`relative inline-flex items-center select-none ${canEdit ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                <input
                  type="checkbox"
                  checked={formData.phoneCall.enabled}
                  onChange={(e) =>
                    updateField((prev) => ({
                      ...prev,
                      phoneCall: { ...prev.phoneCall, enabled: e.target.checked },
                    }))
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600"></div>
              </label>
            </div>
          </div>

          <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                Call Number
              </label>
              <input
                type="text"
                maxLength={30}
                placeholder="e.g. 019XXXXXXXX"
                value={formData.phoneCall.phoneNumber}
                onChange={(e) =>
                  updateField((prev) => ({
                    ...prev,
                    phoneCall: { ...prev.phoneCall, phoneNumber: e.target.value },
                  }))
                }
                className={`w-full px-3.5 py-2.5 text-sm text-[14px] font-medium rounded-xl border bg-white focus:outline-none focus:ring-2 font-mono text-slate-800 ${
                  getFieldError('phoneCall.phoneNumber')
                    ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
                }`}
              />
              {getFieldError('phoneCall.phoneNumber') && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{getFieldError('phoneCall.phoneNumber')}</span>
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                Button Label (Optional)
              </label>
              <input
                type="text"
                maxLength={40}
                placeholder="Call Direct Support"
                value={formData.phoneCall.label || ''}
                onChange={(e) =>
                  updateField((prev) => ({
                    ...prev,
                    phoneCall: { ...prev.phoneCall, label: e.target.value },
                  }))
                }
                className={`w-full px-3.5 py-2.5 text-sm text-[14px] font-medium rounded-xl border bg-white focus:outline-none focus:ring-2 text-slate-800 ${
                  getFieldError('phoneCall.label')
                    ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
                }`}
              />
              {getFieldError('phoneCall.label') && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{getFieldError('phoneCall.label')}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* CARD 3: FACEBOOK MESSENGER */}
        <div
          className={`bg-white rounded-2xl border transition-all p-4 sm:p-6 shadow-xs ${
            formData.messenger.enabled
              ? 'border-slate-200 hover:border-slate-300'
              : 'border-slate-200/80 opacity-75'
          }`}
        >
          <div className="flex items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-tr from-[#0084FF] via-indigo-600 to-[#A824FF] text-white flex items-center justify-center shadow-xs shrink-0">
                <MessengerIcon className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <h4 className="text-base sm:text-[18px] font-bold text-slate-900 leading-tight">
                <span className="block sm:inline">Facebook</span>{' '}
                <span className="block sm:inline">Messenger</span>
              </h4>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {safeMessengerUrl && (
                <a
                  href={safeMessengerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-normal transition-all cursor-pointer"
                  title="Test Facebook Messenger link in new tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Test</span>
                </a>
              )}
              <label className={`relative inline-flex items-center select-none ${canEdit ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                <input
                  type="checkbox"
                  checked={formData.messenger.enabled}
                  onChange={(e) =>
                    updateField((prev) => ({
                      ...prev,
                      messenger: { ...prev.messenger, enabled: e.target.checked },
                    }))
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          </div>

          <div className="pt-4">
            <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
              Messenger Page URL or Username
            </label>
            <input
              type="text"
              maxLength={200}
              placeholder="e.g. uniqdropbd or https://m.me/uniqdropbd"
              value={formData.messenger.pageUrlOrUsername}
              onChange={(e) =>
                updateField((prev) => ({
                  ...prev,
                  messenger: { ...prev.messenger, pageUrlOrUsername: e.target.value },
                }))
              }
              className={`w-full px-3.5 py-2.5 text-sm text-[14px] font-medium rounded-xl border bg-white focus:outline-none focus:ring-2 font-mono text-slate-800 ${
                getFieldError('messenger.pageUrlOrUsername')
                  ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                  : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
              }`}
            />
            {getFieldError('messenger.pageUrlOrUsername') && (
              <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{getFieldError('messenger.pageUrlOrUsername')}</span>
              </p>
            )}
          </div>
        </div>

        {/* CARD 4: WIDGET DISPLAY & GREETING BEHAVIOR (Wires position, showGreetingPopup, greetingMessage) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <div className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base sm:text-[18px] font-bold text-slate-900 leading-tight">
                Widget Position & Greeting Hint
              </h4>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Control floating button placement and periodic help prompt on your storefront
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                Screen Position
              </label>
              <select
                value={formData.position || 'bottom-right'}
                onChange={(e) =>
                  updateField((prev) => ({
                    ...prev,
                    position: e.target.value === 'bottom-left' ? 'bottom-left' : 'bottom-right',
                  }))
                }
                className="w-full px-3.5 py-2.5 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 cursor-pointer"
              >
                <option value="bottom-right">Bottom Right (Default)</option>
                <option value="bottom-left">Bottom Left</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <div>
                <span className="block text-sm font-semibold text-slate-800">
                  Periodic Greeting Pill
                </span>
                <span className="block text-xs text-slate-500">
                  Show subtle help prompt bubble above launcher
                </span>
              </div>
              <label className={`relative inline-flex items-center select-none shrink-0 ${canEdit ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                <input
                  type="checkbox"
                  checked={formData.showGreetingPopup !== false}
                  onChange={(e) =>
                    updateField((prev) => ({
                      ...prev,
                      showGreetingPopup: e.target.checked,
                    }))
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              </label>
            </div>
          </div>

          {formData.showGreetingPopup !== false && (
            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                Greeting Pill Text (Max 80 chars)
              </label>
              <input
                type="text"
                maxLength={80}
                placeholder="সাহায্য লাগবে?"
                value={formData.greetingMessage ?? ''}
                onChange={(e) =>
                  updateField((prev) => ({
                    ...prev,
                    greetingMessage: e.target.value,
                  }))
                }
                className={`w-full px-3.5 py-2.5 text-sm text-[14px] font-medium rounded-xl border bg-white focus:outline-none focus:ring-2 text-slate-800 ${
                  getFieldError('greetingMessage')
                    ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
                }`}
              />
              {getFieldError('greetingMessage') && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{getFieldError('greetingMessage')}</span>
                </p>
              )}
            </div>
          )}
        </div>
      </fieldset>

      {/* 3. LIVE STOREFRONT WIDGET PREVIEW */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-800">
            <Eye className="w-4 h-4 text-emerald-600" />
            <h4 className="text-sm sm:text-base font-bold">Live Storefront Preview</h4>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {!formData.enabled
              ? 'Hidden (Master switch OFF)'
              : activePreviewChannels.length === 0
                ? 'Hidden (No active channels configured)'
                : `${activePreviewChannels.length} active channel${activePreviewChannels.length > 1 ? 's' : ''} • ${formData.position === 'bottom-left' ? 'Bottom Left' : 'Bottom Right'}`}
          </span>
        </div>

        <div className="relative h-48 rounded-xl bg-gradient-to-br from-slate-50 to-slate-100 border border-dashed border-slate-300 overflow-hidden p-4">
          <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
            Storefront Viewport Mockup
          </div>

          {formData.enabled && activePreviewChannels.length > 0 ? (
            <div
              className={`absolute bottom-4 flex flex-col items-center gap-2 ${
                formData.position === 'bottom-left' ? 'left-4' : 'right-4'
              }`}
            >
              {/* Channels Stack Preview */}
              {activePreviewChannels.length > 1 && (
                <div className="flex flex-col items-center gap-1.5">
                  {activePreviewChannels.map((ch) => (
                    <div
                      key={ch.id}
                      title={ch.label}
                      className={`w-8 h-8 rounded-full ${ch.bg} flex items-center justify-center shadow-md border-2 border-white`}
                    >
                      {ch.icon}
                    </div>
                  ))}
                </div>
              )}

              {/* Greeting Pill + Launcher */}
              <div className="relative flex flex-col items-end">
                {formData.showGreetingPopup !== false && (
                  <div
                    className={`mb-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-[11px] font-semibold shadow-sm whitespace-nowrap ${
                      formData.position === 'bottom-left' ? 'self-start' : 'self-end'
                    }`}
                  >
                    {formData.greetingMessage?.trim() || 'সাহায্য লাগবে?'}
                  </div>
                )}
                <div
                  className={`w-11 h-11 rounded-full flex items-center justify-center shadow-lg border-2 border-white ${
                    activePreviewChannels.length === 1
                      ? activePreviewChannels[0].bg
                      : 'bg-gradient-to-r from-emerald-500 to-teal-600'
                  } ${formData.position === 'bottom-left' ? 'self-start' : 'self-end'}`}
                >
                  {activePreviewChannels.length === 1 ? (
                    activePreviewChannels[0].icon
                  ) : (
                    <MessageCircle className="w-5 h-5 text-white" />
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-slate-400 font-medium">
              Widget will not be displayed on the storefront until enabled with at least 1 valid channel.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

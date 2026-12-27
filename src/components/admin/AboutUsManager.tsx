import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useShop } from '../../context/ShopContext';
import { DEFAULT_ABOUT_PAGE } from '../../data/initialData';
import { AboutPageSectionKey, AboutPageSettings } from '../../types';
import { uploadImageToCdn } from '../../utils/imageUpload';
import { getApiUrl } from '../../utils/api';
import {
  ABOUT_LIMITS,
  createAboutItemId,
  normalizeAboutPage,
  pickStoredAboutPage,
  validateAboutPage,
} from '../../utils/aboutPageValidation';
import { ABOUT_ICON_OPTIONS, AboutIcon } from '../common/aboutIcons';
import {
  Check,
  Loader2,
  Upload,
  CheckCircle2,
  LayoutTemplate,
  ShieldCheck,
  BadgeCheck,
  ListOrdered,
  Heart,
  Image as ImageIcon,
  ExternalLink,
  Info,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
} from 'lucide-react';

type SectionTab = AboutPageSectionKey;

const INPUT_CLS =
  'w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-[14px] text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all font-medium disabled:bg-slate-50 disabled:text-slate-500';
const HIGHLIGHT_INPUT_CLS =
  'w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-[14px] text-blue-600 placeholder:text-blue-300 font-bold focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all disabled:bg-slate-50';
const CARD_CLS = 'bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs';
const ICON_BTN_CLS =
  'w-7 h-7 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

const TABS: {
  id: SectionTab;
  label: string;
  icon: React.ElementType;
  activeText: string;
  activeIcon: string;
  inactiveIcon: string;
  barColor: string;
}[] = [
    { id: 'hero', label: 'Hero Section', icon: LayoutTemplate, activeText: 'text-blue-700', activeIcon: 'text-blue-600', inactiveIcon: 'text-blue-500', barColor: 'bg-blue-600' },
    { id: 'trustBar', label: 'Trust Bar', icon: BadgeCheck, activeText: 'text-sky-700', activeIcon: 'text-sky-600', inactiveIcon: 'text-sky-500', barColor: 'bg-sky-600' },
    { id: 'story', label: 'Our Story', icon: ImageIcon, activeText: 'text-indigo-700', activeIcon: 'text-indigo-600', inactiveIcon: 'text-indigo-500', barColor: 'bg-indigo-600' },
    { id: 'whyChoose', label: 'Why Choose Us', icon: ShieldCheck, activeText: 'text-emerald-700', activeIcon: 'text-emerald-600', inactiveIcon: 'text-emerald-500', barColor: 'bg-emerald-600' },
    { id: 'steps', label: 'How It Works', icon: ListOrdered, activeText: 'text-violet-700', activeIcon: 'text-violet-600', inactiveIcon: 'text-violet-500', barColor: 'bg-violet-600' },
    { id: 'promise', label: 'Our Promise', icon: Heart, activeText: 'text-rose-700', activeIcon: 'text-rose-500 fill-rose-500/20', inactiveIcon: 'text-rose-500', barColor: 'bg-rose-500' },
    { id: 'cta', label: 'Call to Action', icon: CheckCircle2, activeText: 'text-amber-700', activeIcon: 'text-amber-600', inactiveIcon: 'text-amber-500', barColor: 'bg-amber-500' },
  ];

const SECTION_LABELS: Record<SectionTab, string> = TABS.reduce(
  (acc, t) => ({ ...acc, [t.id]: t.label }),
  {} as Record<SectionTab, string>
);

/* ---------------------------------- UI primitives ---------------------------------- */

const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode; className?: string }> = ({
  label,
  hint,
  children,
  className,
}) => (
  <div className={className}>
    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">{label}</label>
    {children}
    {hint && <p className="mt-1 text-xs text-slate-400 font-normal">{hint}</p>}
  </div>
);

const SectionVisibility: React.FC<{
  section: SectionTab;
  visible: boolean;
  onChange: (v: boolean) => void;
}> = ({ section, visible, onChange }) => (
  <div className={`${CARD_CLS} !py-3.5 flex items-center justify-between gap-3`}>
    <div className="flex items-center gap-2.5 min-w-0">
      <span
        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${visible ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'
          }`}
      >
        {visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
      </span>
      <div className="min-w-0">
        <p className="text-sm text-[14px] font-bold text-slate-800 truncate">Show "{SECTION_LABELS[section]}" on About page</p>
        <p className="text-xs text-slate-500">
          {visible ? 'Visible to customers.' : 'Hidden from customers. Content is kept for later.'}
        </p>
      </div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={visible}
      aria-label={`Toggle ${SECTION_LABELS[section]} visibility`}
      onClick={() => onChange(!visible)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed ${visible ? 'bg-blue-600' : 'bg-slate-300'
        }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${visible ? 'translate-x-5' : 'translate-x-0.5'
          }`}
      />
    </button>
  </div>
);

const ListHeader: React.FC<{
  title: string;
  count: number;
  max: number;
  addLabel: string;
  onAdd: () => void;
}> = ({ title, count, max, addLabel, onAdd }) => (
  <div className="flex items-center justify-between gap-3">
    <div>
      <p className="text-sm sm:text-base font-bold text-slate-900">{title}</p>
      <p className="text-xs text-slate-400">
        {count} of {max} used
      </p>
    </div>
    <button
      type="button"
      onClick={onAdd}
      disabled={count >= max}
      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 text-blue-600 bg-blue-50/50 hover:bg-blue-50 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
    >
      <Plus className="w-4 h-4" />
      {addLabel}
    </button>
  </div>
);

const RowControls: React.FC<{
  index: number;
  total: number;
  minItems?: number;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
}> = ({ index, total, minItems = 1, onMove, onRemove }) => (
  <div className="flex items-center gap-1.5 shrink-0">
    <button type="button" aria-label="Move up" className={ICON_BTN_CLS} disabled={index === 0} onClick={() => onMove(index, index - 1)}>
      <ArrowUp className="w-3.5 h-3.5" />
    </button>
    <button
      type="button"
      aria-label="Move down"
      className={ICON_BTN_CLS}
      disabled={index === total - 1}
      onClick={() => onMove(index, index + 1)}
    >
      <ArrowDown className="w-3.5 h-3.5" />
    </button>
    <button
      type="button"
      aria-label="Remove"
      className={`${ICON_BTN_CLS} hover:!text-rose-600 hover:!bg-rose-50 hover:!border-rose-200`}
      disabled={total <= minItems}
      onClick={() => onRemove(index)}
    >
      <Trash2 className="w-3.5 h-3.5" />
    </button>
  </div>
);

const IconSelect: React.FC<{ value?: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <div className="flex items-center gap-2">
    <span className="w-9 h-9 shrink-0 rounded-lg bg-blue-50 flex items-center justify-center">
      <AboutIcon name={value} className="w-4.5 h-4.5 text-blue-600" />
    </span>
    <select
      value={value || 'shield'}
      onChange={(e) => onChange(e.target.value)}
      className="flex-1 min-w-0 text-sm text-[14px] bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer"
    >
      {ABOUT_ICON_OPTIONS.map((opt) => (
        <option key={opt.key} value={opt.key}>
          {opt.label}
        </option>
      ))}
    </select>
  </div>
);

const MAX_ABOUT_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_ABOUT_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const FIELD_TO_TAB: Record<string, SectionTab> = {
  heroImage: 'hero',
  trustItems: 'trustBar',
  storyImage: 'story',
  storyStats: 'story',
  features: 'whyChoose',
  steps: 'steps',
  promiseIcon: 'promise',
  promiseItems: 'promise',
};

const ImageField: React.FC<{
  label: string;
  value?: string;
  fit: 'contain' | 'cover';
  uploading: boolean;
  canEdit: boolean;
  emptyText: string;
  hint?: string;
  error?: string;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onChange: (v: string) => void;
  onClear?: () => void;
}> = ({ label, value, fit, uploading, canEdit, emptyText, hint, error, onUpload, onChange, onClear }) => (
  <div className={`${CARD_CLS} space-y-4 ${error ? 'border-rose-300 ring-2 ring-rose-100' : ''}`}>
    <div className="relative rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-blue-50/50 p-2 flex items-center justify-center min-h-[190px] overflow-hidden">
      {value ? (
        <img
          key={value}
          src={value}
          alt={`${label} preview`}
          className={
            fit === 'contain'
              ? 'max-h-[170px] object-contain select-none'
              : 'w-full h-[180px] object-cover rounded-xl select-none'
          }
        />
      ) : (
        <div className="text-center text-slate-400 py-6">
          <ImageIcon className="w-10 h-10 mx-auto text-slate-300 mb-1.5" />
          <p className="text-sm">{emptyText}</p>
        </div>
      )}
    </div>

    <Field label={`Upload ${label}`} hint={hint}>
      <label
        className={`flex items-center justify-center gap-2 w-full px-4 py-2.5 border-2 border-dashed border-slate-200 rounded-xl bg-white text-blue-600 font-semibold text-sm transition-colors ${!canEdit || uploading ? 'opacity-60 cursor-not-allowed' : 'hover:border-blue-400 hover:bg-blue-50/40 cursor-pointer'
          }`}
      >
        {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
        <span>{uploading ? 'Uploading...' : 'Choose Device Image'}</span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={onUpload}
          disabled={uploading || !canEdit}
          className="hidden"
        />
      </label>
    </Field>

    <Field label="Image URL">
      <input
        type="url"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        maxLength={ABOUT_LIMITS.url}
        placeholder="https://..."
        aria-invalid={Boolean(error)}
        className={`${INPUT_CLS} ${error ? '!border-rose-400 focus:!ring-rose-100 focus:!border-rose-500' : ''}`}
      />
      {error && <p className="mt-1.5 text-xs font-medium text-rose-600">{error}</p>}
    </Field>

    {canEdit && value ? (
      <button
        type="button"
        disabled={uploading}
        onClick={() => (onClear ? onClear() : onChange(''))}
        className="text-xs sm:text-sm text-rose-500 hover:text-rose-700 underline font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        Remove / Clear Image
      </button>
    ) : null}
  </div>
);

/* ---------------------------------- Main component ---------------------------------- */

type ImageKey = 'heroImage' | 'storyImage' | 'promiseIcon';

const moveItem = <T,>(list: T[], from: number, to: number): T[] => {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

export const AboutUsManager: React.FC = () => {
  const { settings, updateAboutPage, showToast, can } = useShop();
  const canEdit = can('marketing', 'edit');

  const initial = useMemo(
    () => normalizeAboutPage(pickStoredAboutPage(settings) || DEFAULT_ABOUT_PAGE),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [formData, setFormData] = useState<AboutPageSettings>(initial);
  const [baseline, setBaseline] = useState<string>(() => JSON.stringify(initial));
  const [activeSection, setActiveSection] = useState<SectionTab>('hero');
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [promiseItemIds, setPromiseItemIds] = useState<string[]>(() =>
    (initial.promiseItems || []).map(() => createAboutItemId('promise'))
  );
  const [uploading, setUploading] = useState<Record<ImageKey, boolean>>({
    heroImage: false,
    storyImage: false,
    promiseIcon: false,
  });

  // Once the admin starts typing or uploading, background hydration must never overwrite their edits.
  const userEditedRef = useRef(false);
  const hasHydratedFromSettingsRef = useRef(false);
  const formDataRef = useRef<AboutPageSettings>(initial);
  const mountFetchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    formDataRef.current = formData;
  }, [formData]);

  const hydrate = useCallback((raw: unknown) => {
    if (userEditedRef.current) return;
    const normalized = normalizeAboutPage(raw);
    formDataRef.current = normalized;
    setFormData(normalized);
    setPromiseItemIds((normalized.promiseItems || []).map(() => createAboutItemId('promise')));
    setBaseline(JSON.stringify(normalized));
  }, []);

  // Fetch the freshest copy straight from the database-backed API on mount.
  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    mountFetchAbortRef.current = controller;
    fetch(getApiUrl(`/api/settings/about?_t=${Date.now()}`), {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isMounted && data && typeof data === 'object' && Object.keys(data).length > 0) {
          // The API copy is authoritative; stop the settings fallback from overriding it later.
          hasHydratedFromSettingsRef.current = true;
          hydrate(data);
        }
      })
      .catch(() => { });
    return () => {
      isMounted = false;
      controller.abort();
      if (mountFetchAbortRef.current === controller) {
        mountFetchAbortRef.current = null;
      }
    };
  }, [hydrate]);

  // Fallback: hydrate once from global settings if they arrive after mount.
  useEffect(() => {
    if (hasHydratedFromSettingsRef.current) return;
    const stored = pickStoredAboutPage(settings);
    if (stored) {
      hasHydratedFromSettingsRef.current = true;
      hydrate(stored);
    }
  }, [settings, hydrate]);

  const isDirty = useMemo(() => JSON.stringify(formData) !== baseline, [formData, baseline]);

  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const update = (patch: Partial<AboutPageSettings>) => {
    if (!canEdit) return;
    userEditedRef.current = true;
    hasHydratedFromSettingsRef.current = true;
    mountFetchAbortRef.current?.abort();
    setFieldErrors((prev) => {
      if (Object.keys(prev).length === 0) return prev;
      const next = { ...prev };
      for (const k of Object.keys(patch)) delete next[k];
      return next;
    });
    setFormData((prev) => {
      const next = { ...prev, ...patch };
      formDataRef.current = next;
      return next;
    });
  };

  const setSectionVisible = (key: SectionTab, visible: boolean) => {
    if (!canEdit) return;
    userEditedRef.current = true;
    hasHydratedFromSettingsRef.current = true;
    mountFetchAbortRef.current?.abort();
    setFormData((prev) => {
      const next = { ...prev, sections: { ...(prev.sections || {}), [key]: visible } };
      formDataRef.current = next;
      return next;
    });
  };

  const isVisible = (key: SectionTab) => formData.sections?.[key] !== false;

  const persistAboutImageChange = async (
    key: ImageKey,
    nextUrl: string,
    successMessage: string,
    invalidFallbackMessage: string
  ) => {
    const nextData: AboutPageSettings = {
      ...formDataRef.current,
      [key]: nextUrl,
    };
    formDataRef.current = nextData;
    setFormData(nextData);
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

    const { valid, errors, sanitized } = validateAboutPage(nextData);
    if (!valid) {
      const nextErrors: Record<string, string> = {};
      for (const err of errors) {
        if (err.field && !nextErrors[err.field]) nextErrors[err.field] = err.message;
      }
      setFieldErrors(nextErrors);
      const firstField = errors[0]?.field;
      if (firstField && FIELD_TO_TAB[firstField]) {
        setActiveSection(FIELD_TO_TAB[firstField]);
      }
      showToast(invalidFallbackMessage, 'error');
      return;
    }

    setFieldErrors({});
    setIsSaving(true);
    try {
      const ok = await updateAboutPage(sanitized, { silent: true });
      if (ok) {
        formDataRef.current = sanitized;
        setFormData(sanitized);
        setPromiseItemIds((sanitized.promiseItems || []).map(() => createAboutItemId('promise')));
        setBaseline(JSON.stringify(sanitized));
        userEditedRef.current = false;
        showToast(successMessage, 'success');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageUpload = (key: ImageKey, label: string) => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEdit) return;
    const mime = (file.type || '').toLowerCase();
    if (!ALLOWED_ABOUT_IMAGE_MIMES.has(mime)) {
      showToast('Unsupported image type. Please upload PNG, JPG, WebP, or GIF (SVG is blocked for security).', 'error');
      return;
    }
    if (file.size > MAX_ABOUT_IMAGE_BYTES) {
      showToast(`${label} exceeds the 5MB upload limit. Please select a smaller image.`, 'error');
      return;
    }
    // Lock out background hydration immediately so an in-flight mount fetch can never overwrite this upload.
    userEditedRef.current = true;
    hasHydratedFromSettingsRef.current = true;
    mountFetchAbortRef.current?.abort();
    setUploading((prev) => ({ ...prev, [key]: true }));
    try {
      // strictCdn: never persist raw base64 blobs into store settings.
      const url = await uploadImageToCdn(file, 'uniqdrop_about', undefined, { strictCdn: true });
      await persistAboutImageChange(
        key,
        url,
        `${label} updated and saved!`,
        `${label} uploaded, but another field has an error. Please fix it and click Save Changes.`
      );
    } catch (err) {
      console.error(`Failed to upload ${label}:`, err);
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Failed to upload image. Please try again or paste a direct URL.';
      showToast(msg, 'error');
    } finally {
      setUploading((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleImageClear = (key: ImageKey, label: string) => async () => {
    if (!canEdit || isSaving) return;
    userEditedRef.current = true;
    hasHydratedFromSettingsRef.current = true;
    mountFetchAbortRef.current?.abort();
    await persistAboutImageChange(
      key,
      '',
      `${label} removed and saved!`,
      `${label} cleared, but another field has an error. Please fix it and click Save Changes.`
    );
  };

  const handleSave = async () => {
    if (!canEdit || isSaving) return;
    mountFetchAbortRef.current?.abort();
    const { valid, errors, sanitized } = validateAboutPage(formDataRef.current);
    if (!valid) {
      const nextErrors: Record<string, string> = {};
      for (const err of errors) {
        if (err.field && !nextErrors[err.field]) nextErrors[err.field] = err.message;
      }
      setFieldErrors(nextErrors);
      const firstField = errors[0]?.field;
      if (firstField && FIELD_TO_TAB[firstField]) {
        setActiveSection(FIELD_TO_TAB[firstField]);
      }
      showToast(errors[0]?.message || 'Please fix the highlighted About Us fields.', 'error');
      return;
    }
    setFieldErrors({});
    setIsSaving(true);
    try {
      const ok = await updateAboutPage(sanitized);
      if (ok) {
        formDataRef.current = sanitized;
        setFormData(sanitized);
        setPromiseItemIds((sanitized.promiseItems || []).map(() => createAboutItemId('promise')));
        setBaseline(JSON.stringify(sanitized));
        userEditedRef.current = false;
      }
    } finally {
      setIsSaving(false);
    }
  };

  /* ------------------------------ list helpers ------------------------------ */
  const trustItems = formData.trustItems || [];
  const storyStats = formData.storyStats || [];
  const features = formData.features || [];
  const steps = formData.steps || [];
  const promiseItems = formData.promiseItems || [];

  return (
    <div className="space-y-6">
      {/* Top Header Card — the single Save button for this manager */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Info className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug flex items-center gap-2 flex-wrap">
              <span>About Us</span>
              {isDirty && canEdit && (
                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-semibold tracking-normal">
                  Unsaved changes
                </span>
              )}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/about"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-[9px] rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            View Page
          </a>
          {canEdit && (
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="relative inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap disabled:opacity-50"
            >
              {isDirty && !isSaving && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white" aria-hidden="true" />
              )}
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />
                )}
              </span>
              <span className="inline-flex items-center leading-none">{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          )}
        </div>
      </div>

      {!canEdit && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-800 font-medium">
          You have view-only access to the About Us page. Ask an administrator for Marketing edit permission to make changes.
        </div>
      )}

      {/* Section tabs */}
      <div className="border-b border-slate-200">
        <div className="flex items-end bg-[#eef2f6] px-1.5 pt-1.5 pb-0 rounded-t-xl sm:rounded-t-2xl select-none gap-1 sm:gap-1.5 w-full overflow-x-auto no-scrollbar -mb-[1px]">
          {TABS.map((tab) => {
            const isActive = activeSection === tab.id;
            const IconComponent = tab.icon;
            const hidden = !isVisible(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`relative flex items-center justify-center shrink-0 min-w-[100px] sm:min-w-[120px] h-[40px] sm:h-[43px] pb-1.5 px-3 sm:px-4 rounded-t-lg sm:rounded-t-xl transition-colors duration-150 cursor-pointer select-none ${isActive ? 'bg-white text-slate-900 z-10' : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-white/40'
                  }`}
              >
                <div className={`flex items-center gap-1.5 sm:gap-2 ${hidden ? 'opacity-60' : ''}`}>
                  <IconComponent
                    className={`w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0 ${isActive ? tab.activeIcon : tab.inactiveIcon}`}
                  />
                  <span
                    className={`text-sm text-[14px] font-medium tracking-tight whitespace-nowrap ${isActive ? tab.activeText : 'text-slate-600'
                      } ${hidden ? 'line-through decoration-slate-400' : ''}`}
                  >
                    {tab.label}
                  </span>
                </div>
                {isActive && (
                  <div className="absolute bottom-1 left-0 right-0 flex justify-center pointer-events-none">
                    <motion.span
                      key={`accent-line-${tab.id}`}
                      initial={{ scaleX: 0, opacity: 0 }}
                      animate={{ scaleX: 1, opacity: 1 }}
                      transition={{ duration: 0.35, ease: [0.19, 1, 0.22, 1] }}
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

      <fieldset disabled={!canEdit} className="space-y-6 min-w-0 border-0 p-0 m-0">
        <SectionVisibility
          section={activeSection}
          visible={isVisible(activeSection)}
          onChange={(v) => setSectionVisible(activeSection, v)}
        />

        {/* ============================== HERO ============================== */}
        {activeSection === 'hero' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className={`lg:col-span-7 ${CARD_CLS} space-y-4`}>
              <Field label="Eyebrow / Badge Text">
                <input
                  type="text"
                  value={formData.heroBadge || ''}
                  maxLength={ABOUT_LIMITS.shortText}
                  onChange={(e) => update({ heroBadge: e.target.value })}
                  placeholder="ABOUT UNIQDROP"
                  className={INPUT_CLS}
                />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Title (line 1)">
                  <input
                    type="text"
                    value={formData.heroTitle || ''}
                    maxLength={ABOUT_LIMITS.title}
                    onChange={(e) => update({ heroTitle: e.target.value })}
                    placeholder="Find What's Different."
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Highlight Text (blue line)">
                  <input
                    type="text"
                    value={formData.heroHighlightText || ''}
                    maxLength={ABOUT_LIMITS.title}
                    onChange={(e) => update({ heroHighlightText: e.target.value })}
                    placeholder="Love What's Yours."
                    className={HIGHLIGHT_INPUT_CLS}
                  />
                </Field>
              </div>
              <Field label="Subtitle / Description">
                <textarea
                  rows={3}
                  value={formData.heroSubtitle || ''}
                  maxLength={ABOUT_LIMITS.paragraph}
                  onChange={(e) => update({ heroSubtitle: e.target.value })}
                  placeholder="UniqDrop is a home for trending gadgets, smart devices, gifts and home decor..."
                  className={`${INPUT_CLS} leading-relaxed`}
                />
              </Field>
              <Field label="Button Text" hint="Button opens the Shop page.">
                <input
                  type="text"
                  value={formData.heroBtnText || ''}
                  maxLength={ABOUT_LIMITS.shortText}
                  onChange={(e) => update({ heroBtnText: e.target.value })}
                  placeholder="Explore Our Products"
                  className={INPUT_CLS}
                />
              </Field>
            </div>
            <div className="lg:col-span-5">
              <ImageField
                label="Hero Image"
                value={formData.heroImage}
                fit="contain"
                uploading={uploading.heroImage}
                canEdit={canEdit}
                emptyText="No hero image — a branded placeholder is shown"
                hint="Transparent PNG/WebP product shots work best (approx. 1200×1000, max 5MB)."
                error={fieldErrors.heroImage}
                onUpload={handleImageUpload('heroImage', 'Hero image')}
                onChange={(v) => update({ heroImage: v })}
                onClear={handleImageClear('heroImage', 'Hero image')}
              />
            </div>
          </div>
        )}

        {/* ============================== TRUST BAR ============================== */}
        {activeSection === 'trustBar' && (
          <div className={`${CARD_CLS} space-y-4`}>
            <ListHeader
              title="Trust Bar Items"
              count={trustItems.length}
              max={ABOUT_LIMITS.trustItems.max}
              addLabel="Add Item"
              onAdd={() =>
                update({ trustItems: [...trustItems, { id: createAboutItemId('trust'), icon: 'shield', label: '' }] })
              }
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {trustItems.map((item, index) => (
                <div key={item.id} className="p-4 rounded-2xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-sky-600 uppercase tracking-wider">Item #{index + 1}</span>
                    <RowControls
                      index={index}
                      total={trustItems.length}
                      minItems={0}
                      onMove={(f, t) => update({ trustItems: moveItem(trustItems, f, t) })}
                      onRemove={(i) => update({ trustItems: trustItems.filter((_, idx) => idx !== i) })}
                    />
                  </div>
                  <IconSelect
                    value={item.icon}
                    onChange={(v) =>
                      update({ trustItems: trustItems.map((it, idx) => (idx === index ? { ...it, icon: v } : it)) })
                    }
                  />
                  <input
                    type="text"
                    value={item.label}
                    maxLength={ABOUT_LIMITS.shortText}
                    onChange={(e) =>
                      update({
                        trustItems: trustItems.map((it, idx) => (idx === index ? { ...it, label: e.target.value } : it)),
                      })
                    }
                    placeholder="e.g. Cash on Delivery"
                    className={INPUT_CLS}
                  />
                </div>
              ))}
            </div>
            {trustItems.length === 0 && (
              <p className="text-sm text-slate-500 text-center py-6">No items — the trust bar will be hidden.</p>
            )}
          </div>
        )}

        {/* ============================== STORY ============================== */}
        {activeSection === 'story' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className={`lg:col-span-7 ${CARD_CLS} space-y-4`}>
                <Field label="Eyebrow / Badge Text">
                  <input
                    type="text"
                    value={formData.storyBadge || ''}
                    maxLength={ABOUT_LIMITS.shortText}
                    onChange={(e) => update({ storyBadge: e.target.value })}
                    placeholder="Our Story"
                    className={INPUT_CLS}
                  />
                </Field>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Title" hint='Text after ". " moves to line 2.'>
                    <input
                      type="text"
                      value={formData.storyTitle || ''}
                      maxLength={ABOUT_LIMITS.title}
                      onChange={(e) => update({ storyTitle: e.target.value })}
                      placeholder="A Little Different. A Lot More"
                      className={INPUT_CLS}
                    />
                  </Field>
                  <Field label="Highlight Text">
                    <input
                      type="text"
                      value={formData.storyHighlightText || ''}
                      maxLength={ABOUT_LIMITS.title}
                      onChange={(e) => update({ storyHighlightText: e.target.value })}
                      placeholder="Unique."
                      className={HIGHLIGHT_INPUT_CLS}
                    />
                  </Field>
                </div>
                <Field label="Story Description">
                  <textarea
                    rows={5}
                    value={formData.storyParagraph || ''}
                    maxLength={ABOUT_LIMITS.paragraph}
                    onChange={(e) => update({ storyParagraph: e.target.value })}
                    placeholder="UniqDrop began with one simple idea..."
                    className={`${INPUT_CLS} leading-relaxed`}
                  />
                </Field>
              </div>
              <div className="lg:col-span-5">
                <ImageField
                  label="Story Image"
                  value={formData.storyImage}
                  fit="cover"
                  uploading={uploading.storyImage}
                  canEdit={canEdit}
                  emptyText="No story image — text spans full width"
                  hint="Landscape lifestyle/brand photo (4:3, approx. 1200×900, max 5MB)."
                  error={fieldErrors.storyImage}
                  onUpload={handleImageUpload('storyImage', 'Story image')}
                  onChange={(v) => update({ storyImage: v })}
                  onClear={handleImageClear('storyImage', 'Story image')}
                />
              </div>
            </div>

            <div className={`${CARD_CLS} space-y-4`}>
              <ListHeader
                title="Story Stats"
                count={storyStats.length}
                max={ABOUT_LIMITS.storyStats.max}
                addLabel="Add Stat"
                onAdd={() => update({ storyStats: [...storyStats, { id: createAboutItemId('stat'), value: '', label: '' }] })}
              />
              <p className="text-xs text-slate-500 -mt-2">
                Use real, accurate numbers (e.g. "500+", "64"). Stats with an empty value are not shown.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {storyStats.map((stat, index) => (
                  <div key={stat.id} className="p-4 rounded-2xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">Stat #{index + 1}</span>
                      <RowControls
                        index={index}
                        total={storyStats.length}
                        minItems={0}
                        onMove={(f, t) => update({ storyStats: moveItem(storyStats, f, t) })}
                        onRemove={(i) => update({ storyStats: storyStats.filter((_, idx) => idx !== i) })}
                      />
                    </div>
                    <input
                      type="text"
                      value={stat.value}
                      maxLength={ABOUT_LIMITS.statValue}
                      onChange={(e) =>
                        update({
                          storyStats: storyStats.map((s, idx) => (idx === index ? { ...s, value: e.target.value } : s)),
                        })
                      }
                      placeholder="500+"
                      className={`${INPUT_CLS} !font-bold`}
                    />
                    <input
                      type="text"
                      value={stat.label}
                      maxLength={ABOUT_LIMITS.shortText}
                      onChange={(e) =>
                        update({
                          storyStats: storyStats.map((s, idx) => (idx === index ? { ...s, label: e.target.value } : s)),
                        })
                      }
                      placeholder="Products"
                      className={INPUT_CLS}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ============================== WHY CHOOSE ============================== */}
        {activeSection === 'whyChoose' && (
          <div className={`${CARD_CLS} space-y-6`}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label="Eyebrow / Badge Text">
                <input
                  type="text"
                  value={formData.whyChooseBadge || ''}
                  maxLength={ABOUT_LIMITS.shortText}
                  onChange={(e) => update({ whyChooseBadge: e.target.value })}
                  placeholder="Why UniqDrop"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Title">
                <input
                  type="text"
                  value={formData.whyChooseTitle || ''}
                  maxLength={ABOUT_LIMITS.title}
                  onChange={(e) => update({ whyChooseTitle: e.target.value })}
                  placeholder="Why Choose"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Highlight Text">
                <input
                  type="text"
                  value={formData.whyChooseHighlightText || ''}
                  maxLength={ABOUT_LIMITS.title}
                  onChange={(e) => update({ whyChooseHighlightText: e.target.value })}
                  placeholder="UniqDrop?"
                  className={HIGHLIGHT_INPUT_CLS}
                />
              </Field>
            </div>

            <ListHeader
              title="Feature Cards"
              count={features.length}
              max={ABOUT_LIMITS.features.max}
              addLabel="Add Card"
              onAdd={() =>
                update({ features: [...features, { id: createAboutItemId('feat'), icon: 'shield', title: '', subtitle: '' }] })
              }
            />
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {features.map((feat, index) => (
                <div key={feat.id} className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Card #{index + 1}</span>
                    <RowControls
                      index={index}
                      total={features.length}
                      minItems={0}
                      onMove={(f, t) => update({ features: moveItem(features, f, t) })}
                      onRemove={(i) => update({ features: features.filter((_, idx) => idx !== i) })}
                    />
                  </div>
                  <IconSelect
                    value={feat.icon}
                    onChange={(v) => update({ features: features.map((f, idx) => (idx === index ? { ...f, icon: v } : f)) })}
                  />
                  <Field label="Card Title">
                    <input
                      type="text"
                      value={feat.title}
                      maxLength={ABOUT_LIMITS.shortText}
                      onChange={(e) =>
                        update({ features: features.map((f, idx) => (idx === index ? { ...f, title: e.target.value } : f)) })
                      }
                      placeholder="Quality Checked"
                      className={`${INPUT_CLS} !font-semibold`}
                    />
                  </Field>
                  <Field label="Card Description">
                    <textarea
                      rows={2}
                      value={feat.subtitle}
                      maxLength={ABOUT_LIMITS.title * 2}
                      onChange={(e) =>
                        update({
                          features: features.map((f, idx) => (idx === index ? { ...f, subtitle: e.target.value } : f)),
                        })
                      }
                      placeholder="Every product is checked before it reaches you."
                      className={`${INPUT_CLS} leading-relaxed`}
                    />
                  </Field>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================== HOW IT WORKS ============================== */}
        {activeSection === 'steps' && (
          <div className={`${CARD_CLS} space-y-6`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Eyebrow / Badge Text">
                <input
                  type="text"
                  value={formData.stepsBadge || ''}
                  maxLength={ABOUT_LIMITS.shortText}
                  onChange={(e) => update({ stepsBadge: e.target.value })}
                  placeholder="How It Works"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Title">
                <input
                  type="text"
                  value={formData.stepsTitle || ''}
                  maxLength={ABOUT_LIMITS.title}
                  onChange={(e) => update({ stepsTitle: e.target.value })}
                  placeholder="Three simple steps."
                  className={INPUT_CLS}
                />
              </Field>
            </div>

            <ListHeader
              title="Steps"
              count={steps.length}
              max={ABOUT_LIMITS.steps.max}
              addLabel="Add Step"
              onAdd={() => update({ steps: [...steps, { id: createAboutItemId('step'), title: '', subtitle: '' }] })}
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {steps.map((step, index) => (
                <div key={step.id} className="p-4 rounded-2xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-violet-600 uppercase tracking-wider">
                      <span className="w-6 h-6 rounded-full border-[1.5px] border-violet-500 flex items-center justify-center text-xs">
                        {index + 1}
                      </span>
                      Step
                    </span>
                    <RowControls
                      index={index}
                      total={steps.length}
                      minItems={0}
                      onMove={(f, t) => update({ steps: moveItem(steps, f, t) })}
                      onRemove={(i) => update({ steps: steps.filter((_, idx) => idx !== i) })}
                    />
                  </div>
                  <input
                    type="text"
                    value={step.title}
                    maxLength={ABOUT_LIMITS.shortText}
                    onChange={(e) =>
                      update({ steps: steps.map((s, idx) => (idx === index ? { ...s, title: e.target.value } : s)) })
                    }
                    placeholder="Choose"
                    className={`${INPUT_CLS} !font-semibold`}
                  />
                  <input
                    type="text"
                    value={step.subtitle}
                    maxLength={ABOUT_LIMITS.title * 2}
                    onChange={(e) =>
                      update({ steps: steps.map((s, idx) => (idx === index ? { ...s, subtitle: e.target.value } : s)) })
                    }
                    placeholder="Find something you love."
                    className={INPUT_CLS}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================== PROMISE ============================== */}
        {activeSection === 'promise' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className={`lg:col-span-7 ${CARD_CLS} space-y-4`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Eyebrow / Badge Text">
                  <input
                    type="text"
                    value={formData.promiseBadge || ''}
                    maxLength={ABOUT_LIMITS.shortText}
                    onChange={(e) => update({ promiseBadge: e.target.value })}
                    placeholder="Our Promise"
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Title">
                  <input
                    type="text"
                    value={formData.promiseTitle || ''}
                    maxLength={ABOUT_LIMITS.title}
                    onChange={(e) => update({ promiseTitle: e.target.value })}
                    placeholder="Shopping You Can Feel Good About."
                    className={`${INPUT_CLS} !font-bold`}
                  />
                </Field>
              </div>
              <Field label="Description">
                <textarea
                  rows={3}
                  value={formData.promiseDescription || ''}
                  maxLength={ABOUT_LIMITS.paragraph}
                  onChange={(e) => update({ promiseDescription: e.target.value })}
                  placeholder="From choosing a product to opening your parcel..."
                  className={`${INPUT_CLS} leading-relaxed`}
                />
              </Field>

              <ListHeader
                title="Promise Points"
                count={promiseItems.length}
                max={ABOUT_LIMITS.promiseItems.max}
                addLabel="Add Point"
                onAdd={() => {
                  setPromiseItemIds((prev) => [...prev, createAboutItemId('promise')]);
                  update({ promiseItems: [...promiseItems, ''] });
                }}
              />
              <div className="space-y-2.5">
                {promiseItems.map((item, idx) => (
                  <div key={promiseItemIds[idx] || `promise-fallback-${idx}`} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                    <input
                      type="text"
                      value={item}
                      maxLength={ABOUT_LIMITS.shortText}
                      onChange={(e) =>
                        update({ promiseItems: promiseItems.map((p, i) => (i === idx ? e.target.value : p)) })
                      }
                      placeholder={`Point ${idx + 1}`}
                      className={INPUT_CLS}
                    />
                    <RowControls
                      index={idx}
                      total={promiseItems.length}
                      minItems={0}
                      onMove={(f, t) => {
                        setPromiseItemIds((prev) => moveItem(prev, f, t));
                        update({ promiseItems: moveItem(promiseItems, f, t) });
                      }}
                      onRemove={(i) => {
                        setPromiseItemIds((prev) => prev.filter((_, j) => j !== i));
                        update({ promiseItems: promiseItems.filter((_, j) => j !== i) });
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="lg:col-span-5">
              <ImageField
                label="Promise Icon (optional)"
                value={formData.promiseIcon}
                fit="contain"
                uploading={uploading.promiseIcon}
                canEdit={canEdit}
                emptyText="No icon — section shows text only"
                hint="Small square icon shown above the badge on the dark section (transparent PNG/WebP, max 5MB)."
                error={fieldErrors.promiseIcon}
                onUpload={handleImageUpload('promiseIcon', 'Promise icon')}
                onChange={(v) => update({ promiseIcon: v })}
                onClear={handleImageClear('promiseIcon', 'Promise icon')}
              />
            </div>
          </div>
        )}

        {/* ============================== CTA ============================== */}
        {activeSection === 'cta' && (
          <div className={`${CARD_CLS} space-y-4`}>
            <Field label="Title">
              <input
                type="text"
                value={formData.ctaTitle || ''}
                maxLength={ABOUT_LIMITS.title}
                onChange={(e) => update({ ctaTitle: e.target.value })}
                placeholder="Ready to find something unique?"
                className={`${INPUT_CLS} !font-bold`}
              />
            </Field>
            <Field label="Subtitle">
              <input
                type="text"
                value={formData.ctaSubtitle || ''}
                maxLength={ABOUT_LIMITS.paragraph}
                onChange={(e) => update({ ctaSubtitle: e.target.value })}
                placeholder="Explore our latest gadgets, gifts and home decor."
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Button Text" hint="Button opens the Shop page.">
              <input
                type="text"
                value={formData.ctaBtnText || ''}
                maxLength={ABOUT_LIMITS.shortText}
                onChange={(e) => update({ ctaBtnText: e.target.value })}
                placeholder="Start Exploring"
                className={INPUT_CLS}
              />
            </Field>
          </div>
        )}
      </fieldset>
    </div>
  );
};

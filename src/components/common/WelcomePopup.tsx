import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Gift,
  Sparkles,
  Tag,
  ShoppingBag,
  Percent,
  ArrowRight,
  Flame,
  Award,
  Zap,
  ExternalLink,
  CheckCircle2,
  Package,
  Image as ImageIcon,
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { WelcomePopupSettings, WelcomePopupProductItem } from '../../types';
import {
  sanitizeSafePopupLink,
  sanitizeSafePopupImageUrl,
  isWelcomePopupScheduleActive,
} from '../../utils/welcomePopupValidation';

// Map icon string identifier to Crisp Lucide Icon
const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  gift: Gift,
  sparkles: Sparkles,
  tag: Tag,
  bag: ShoppingBag,
  percent: Percent,
  flame: Flame,
  award: Award,
  zap: Zap,
};

interface WelcomePopupProps {
  /** Optional override for admin live preview */
  previewSettings?: WelcomePopupSettings;
  /** Whether this instance is running in admin preview mode */
  isPreview?: boolean;
  /** Simulated preview viewport */
  previewDevice?: 'desktop' | 'mobile';
  /** External trigger to restart preview */
  previewRunKey?: number;
}

export const WelcomePopup: React.FC<WelcomePopupProps> = ({
  previewSettings,
  isPreview = false,
  previewDevice = 'desktop',
  previewRunKey = 0,
}) => {
  const { welcomePopup: contextPopup, activeTab, setActiveTab } = useShop();
  const popup = previewSettings || contextPopup;

  const [isOpen, setIsOpen] = useState(isPreview);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(100); // 100 to 0 (decreasing countdown)
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  // Refs for animation timer and accessibility
  const modalRef = useRef<HTMLDivElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const elapsedBeforePauseRef = useRef<number>(0);
  const isPausedRef = useRef<boolean>(false);
  const isDismissedRef = useRef<boolean>(false);
  const hasTriggeredOnPageRef = useRef<boolean>(false);
  const prevTabRef = useRef(activeTab);

  // Reset page view trigger state only when activeTab (page route) actually changes
  useEffect(() => {
    if (prevTabRef.current !== activeTab) {
      prevTabRef.current = activeTab;
      hasTriggeredOnPageRef.current = false;
      isDismissedRef.current = false;
    }
  }, [activeTab]);

  // Sync isPausedRef
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  // Reset cached imageErrors when bannerImage or productGrid changes so fixed URLs render immediately
  useEffect(() => {
    setImageErrors({});
  }, [popup?.bannerImage, popup?.productGrid]);

  // Immediate Banner Image Preload: Pre-cache validated banner image safely (no unescaped querySelector)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const safeBanner = sanitizeSafePopupImageUrl(popup?.bannerImage);
    if (!safeBanner) return;

    const img = new Image();
    img.src = safeBanner;

    const existingLinks = Array.from(document.querySelectorAll('link[rel="preload"]'));
    const alreadyExists = existingLinks.some((el) => el.getAttribute('href') === safeBanner);
    if (!alreadyExists) {
      const link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'image';
      link.href = safeBanner;
      link.setAttribute('fetchpriority', 'high');
      document.head.appendChild(link);
    }
  }, [popup?.bannerImage]);

  // Check if current user prefers reduced motion
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Determine whether popup is eligible to display
  const isEligible = useCallback(() => {
    if (isPreview) return true;
    if (!popup || !popup.isEnabled) return false;

    // Hard prohibition: NEVER show on cart, checkout, or admin routes
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname.toLowerCase();
      if (
        pathname.includes('uniqdrop-admin') ||
        pathname.includes('/checkout') ||
        pathname.includes('/cart') ||
        pathname.includes('/order-success')
      ) {
        return false;
      }
    }

    if (
      activeTab === 'admin' ||
      activeTab === 'checkout' ||
      activeTab === 'cart' ||
      activeTab === 'order-success'
    ) {
      return false;
    }

    // Target Pages rule (default: home only)
    const targetPages = popup.rules?.targetPages || 'home_only';
    if (targetPages === 'home_only' && activeTab !== 'home') {
      return false;
    }

    // Target Devices rule
    const targetDevices = popup.rules?.targetDevices || 'all';
    if (typeof window !== 'undefined') {
      const isMobile = window.innerWidth < 768;
      if (targetDevices === 'desktop_only' && isMobile) return false;
      if (targetDevices === 'mobile_only' && !isMobile) return false;
    }

    // Timezone-safe date scheduling rules (Asia/Dhaka +06:00 aware)
    if (!isWelcomePopupScheduleActive(popup)) return false;

    // Frequency and version check
    const version = popup.version || 1;
    const frequency = popup.rules?.frequency || 'first_visit_only';

    if (typeof window !== 'undefined') {
      try {
        const storageKey = `uniqdrop_welcome_popup_v${version}`;

        // 1. Check "Don't show again" timed dismissal
        const dismissHours = popup.dontShowAgainHours ?? popup.rules?.hoursInterval ?? 1;
        const cooldownMs = dismissHours * 3600 * 1000;
        const dismissedTime = localStorage.getItem(`${storageKey}_dismissed_time`);

        if (dismissedTime) {
          const diffMs = Date.now() - parseInt(dismissedTime, 10);
          if (diffMs < cooldownMs) {
            return false; // Still within cooldown window
          } else {
            // Cooldown expired: clear timed dismissal flag without erasing first_visit_only seen marker
            localStorage.removeItem(`${storageKey}_dismissed_time`);
            localStorage.removeItem(`${storageKey}_dismissed`);
            if (frequency !== 'first_visit_only') {
              localStorage.removeItem(storageKey);
            }
          }
        } else if (localStorage.getItem(`${storageKey}_dismissed`) === 'true') {
          // Backward compatibility for legacy stored flag
          localStorage.setItem(`${storageKey}_dismissed_time`, Date.now().toString());
          localStorage.removeItem(`${storageKey}_dismissed`);
          return false;
        }

        if (frequency === 'first_visit_only') {
          if (localStorage.getItem(storageKey)) return false;
        } else if (frequency === 'once_per_session') {
          if (sessionStorage.getItem(storageKey)) return false;
        } else if (frequency === 'every_hours') {
          const lastSeen = localStorage.getItem(`${storageKey}_time`);
          if (lastSeen) {
            const hoursInterval = popup.rules?.hoursInterval || 24;
            const diffMs = Date.now() - parseInt(lastSeen, 10);
            if (diffMs < hoursInterval * 3600 * 1000) return false;
          }
        }
      } catch {
        // Fallback gracefully on storage access denial
      }
    }

    return true;
  }, [popup, activeTab, isPreview]);

  // Mark popup as shown/dismissed in storage according to frequency rule
  const markAsSeen = useCallback(() => {
    if (isPreview || !popup) return;
    const version = popup.version || 1;
    const storageKey = `uniqdrop_welcome_popup_v${version}`;
    const frequency = popup.rules?.frequency || 'first_visit_only';

    try {
      if (frequency === 'first_visit_only') {
        localStorage.setItem(storageKey, 'true');
      } else if (frequency === 'once_per_session') {
        sessionStorage.setItem(storageKey, 'true');
      } else if (frequency === 'every_hours') {
        localStorage.setItem(`${storageKey}_time`, Date.now().toString());
      }
    } catch {
      // Storage access blocked or full
    }
  }, [popup, isPreview]);

  // Open with delay (storefront only; preview is always open)
  useEffect(() => {
    if (isPreview) {
      setIsOpen(true);
      return;
    }

    // If already dismissed or already triggered on current page view, NEVER reopen on tab switch or focus
    if (isDismissedRef.current || hasTriggeredOnPageRef.current) {
      return;
    }

    if (!isEligible()) {
      setIsOpen(false);
      return;
    }

    const delayMs = Math.max(0, (popup?.timer?.delaySeconds ?? 1.5) * 1000);
    const timerId = window.setTimeout(() => {
      if (!isDismissedRef.current && !hasTriggeredOnPageRef.current && isEligible()) {
        hasTriggeredOnPageRef.current = true;
        setIsOpen(true);
        markAsSeen();
      }
    }, delayMs);

    return () => clearTimeout(timerId);
  }, [popup, isEligible, markAsSeen, previewRunKey, activeTab, isPreview]);

  // Progress Bar and Auto-close Countdown Loop (Smooth countdown from 100% down to 0%)
  useEffect(() => {
    if (!popup) return;
    if (isPreview) {
      if (popup.timer?.showProgressBar === false) {
        setProgress(0);
        return;
      }

      const durationMs = Math.max(1000, (popup.timer?.durationSeconds ?? 8) * 1000);
      let previewStartTime: number | null = null;
      let frameId: number | null = null;

      const loopStep = (timestamp: number) => {
        if (!previewStartTime) previewStartTime = timestamp;
        const elapsed = timestamp - previewStartTime;
        const remainingProgress = Math.max(0, 100 - ((elapsed % durationMs) / durationMs) * 100);
        setProgress(remainingProgress);
        frameId = requestAnimationFrame(loopStep);
      };

      frameId = requestAnimationFrame(loopStep);
      return () => {
        if (frameId) cancelAnimationFrame(frameId);
      };
    }

    if (!isOpen) {
      setProgress(100);
      elapsedBeforePauseRef.current = 0;
      startTimeRef.current = null;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      return;
    }

    const durationMs = Math.max(1000, (popup.timer?.durationSeconds ?? 8) * 1000);

    const step = (timestamp: number) => {
      if (!startTimeRef.current) {
        startTimeRef.current = timestamp - elapsedBeforePauseRef.current;
      }

      if (!isPausedRef.current) {
        const totalElapsed = timestamp - startTimeRef.current;
        elapsedBeforePauseRef.current = totalElapsed;
        const remainingProgress = Math.max(0, 100 - (totalElapsed / durationMs) * 100);
        setProgress(remainingProgress);

        if (totalElapsed >= durationMs) {
          // Duration reached -> smoothly close
          setIsOpen(false);
          isDismissedRef.current = true;
          return;
        }
      } else {
        // Paused: adjust startTimeRef so no time accumulates
        startTimeRef.current = timestamp - elapsedBeforePauseRef.current;
      }

      animFrameRef.current = requestAnimationFrame(step);
    };

    animFrameRef.current = requestAnimationFrame(step);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isOpen, popup.timer?.durationSeconds, popup.timer?.showProgressBar, isPreview]);

  // Handle Tab Visibility Changes: Pause when user switches tab
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setIsPaused(true);
      } else {
        setIsPaused(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Accessibility: Focus trap & Escape key listener (storefront modal only; disabled in admin preview)
  useEffect(() => {
    if (!isOpen || isPreview) return;

    // Save previous active element to restore later
    if (typeof document !== 'undefined') {
      previousActiveElementRef.current = document.activeElement as HTMLElement;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isPreview) return;
        e.preventDefault();
        setIsOpen(false);
        isDismissedRef.current = true;
        return;
      }

      // Trap Tab key inside modal
      if (e.key === 'Tab' && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;

        const firstElement = focusable[0];
        const lastElement = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      // Restore previous focus on unmount/close
      if (previousActiveElementRef.current && typeof previousActiveElementRef.current.focus === 'function') {
        previousActiveElementRef.current.focus();
      }
    };
  }, [isOpen, isPreview]);

  const handleDontShowAgainClick = useCallback((e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!isPreview && popup) {
      try {
        const version = popup.version || 1;
        const storageKey = `uniqdrop_welcome_popup_v${version}`;
        localStorage.setItem(`${storageKey}_dismissed_time`, Date.now().toString());
        localStorage.setItem(`${storageKey}_dismissed`, 'true');
      } catch { }
    }
    if (isPreview) {
      return;
    }
    setIsOpen(false);
    isDismissedRef.current = true;
  }, [isPreview, popup]);

  const handleClose = () => {
    if (isPreview) {
      return;
    }
    setIsOpen(false);
    isDismissedRef.current = true;
  };

  const handleCtaClick = (e: React.MouseEvent, link?: string) => {
    e.preventDefault();
    if (isPreview) {
      return;
    }
    handleClose();
    const safeLink = sanitizeSafePopupLink(link);
    if (!safeLink) return;

    if (safeLink.startsWith('http://') || safeLink.startsWith('https://')) {
      window.open(safeLink, '_blank', 'noopener,noreferrer');
      return;
    }

    // Safe internal SPA navigation (no hard page reload, guaranteed relative "/" path)
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', safeLink);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    if (safeLink.startsWith('/shop') || safeLink === '/shop') {
      if (setActiveTab) setActiveTab('shop');
    }
  };

  if (!popup) {
    return null;
  }

  const activeType = popup.popupType || (popup as any).type || 'offer_card';

  // Visual styling parameters
  const accent = popup.styling?.accentColor || '#0160FD';
  const radius = popup.styling?.borderRadius || '2xl';
  // 50% backdrop dimming (soft neutral dark)
  const overlayOpacityVal = (popup.styling?.overlayOpacity ?? 50) / 100;
  const showProgress = popup.timer?.showProgressBar !== false;

  // Radius mapping conforming to Tailwind standard
  const radiusClass =
    radius === 'none'
      ? 'rounded-none'
      : radius === 'sm'
        ? 'rounded-sm'
        : radius === 'md'
          ? 'rounded-md'
          : radius === 'lg'
            ? 'rounded-lg'
            : radius === 'xl'
              ? 'rounded-xl'
              : radius === '3xl'
                ? 'rounded-3xl'
                : radius === 'full'
                  ? 'rounded-[32px]'
                  : 'rounded-2xl';

  // Layout and mobile viewport detection
  const isMobileLayout = previewDevice === 'mobile';

  // Size mapping (Full banner uses portrait flyer proportion)
  const size = popup.styling?.size || 'md';
  const isFullBanner = activeType === 'banner_image' && (popup.bannerMode || 'full') === 'full';
  const maxWidthClass = isFullBanner
    ? isMobileLayout
      ? size === 'sm'
        ? 'max-w-[300px]'
        : size === 'lg'
          ? 'max-w-[345px]'
          : 'max-w-[335px]'
      : size === 'sm'
        ? 'max-w-[315px] sm:max-w-[400px]'
        : size === 'lg'
          ? 'max-w-[355px] sm:max-w-[465px]'
          : 'max-w-[348px] sm:max-w-[452px]'
    : size === 'sm'
      ? 'max-w-sm'
      : size === 'lg'
        ? 'max-w-xl'
        : 'max-w-[485px] sm:max-w-[495px]';

  // Button styling mapping (respects custom accent color for solid, gradient, and outline)
  const btnStyle = popup.styling?.buttonStyle || 'solid';
  const btnClasses =
    btnStyle === 'gradient'
      ? 'text-white shadow-lg hover:brightness-110'
      : btnStyle === 'outline'
        ? 'border-2 bg-transparent hover:opacity-85'
        : 'text-white shadow-lg hover:brightness-105';
  const btnInlineStyle: React.CSSProperties =
    btnStyle === 'gradient'
      ? { background: `linear-gradient(135deg, ${accent} 0%, #4f46e5 100%)`, boxShadow: `0 10px 24px -6px ${accent}55` }
      : btnStyle === 'outline'
        ? { borderColor: accent, color: accent }
        : { backgroundColor: accent, borderColor: accent, boxShadow: `0 10px 24px -6px ${accent}45` };

  // Dynamic Icon
  const IconComponent = ICON_MAP[popup.icon || 'gift'] || Gift;

  // Animation variants
  const animType = popup.styling?.animationType || 'scale-up';
  const modalVariants: any = prefersReducedMotion
    ? {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
    }
    : animType === 'slide-up'
      ? {
        initial: { opacity: 0, y: 40, scale: 0.98 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: 30, scale: 0.98 },
      }
      : animType === 'bounce'
        ? {
          initial: { opacity: 0, scale: 0.7 },
          animate: {
            opacity: 1,
            scale: 1,
            transition: { type: 'spring', stiffness: 350, damping: 20 },
          },
          exit: { opacity: 0, scale: 0.85 },
        }
        : animType === 'fade'
          ? {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            exit: { opacity: 0 },
          }
          : {
            // default scale-up
            initial: { opacity: 0, scale: 0.92, y: 12 },
            animate: { opacity: 1, scale: 1, y: 0 },
            exit: { opacity: 0, scale: 0.94, y: 10 },
          };

  return (
    <AnimatePresence>
      {(isOpen || isPreview) && (
        <motion.div
          key="welcome-popup-root"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.05 : 0.24, ease: 'easeOut' }}
          className={
            isPreview
              ? 'relative w-full h-full flex items-center justify-center p-1 sm:p-2 select-none overflow-hidden bg-transparent'
              : 'fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 select-none overflow-y-auto'
          }
          role="dialog"
          data-welcome-popup="true"
          aria-modal={isPreview ? undefined : true}
          aria-labelledby={isFullBanner ? undefined : 'welcome-popup-headline'}
          aria-label={isFullBanner ? (popup.bannerAlt || 'Promotional Offer') : undefined}
        >
          {/* Backdrop Overlay - Light translucent veil matching reference design */}
          {!isPreview && (
            <motion.div
              key="welcome-popup-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0.05 : 0.24, ease: 'easeOut' }}
              className="fixed inset-0"
              style={{ backgroundColor: `rgba(0, 0, 0, ${overlayOpacityVal})` }}
              onClick={handleClose}
              aria-hidden="true"
            />
          )}

          {/* Modal Container */}
          <motion.div
            ref={modalRef}
            tabIndex={-1}
            key={isPreview ? `preview-${activeType}` : 'welcome-popup-modal'}
            variants={modalVariants}
            initial={isPreview ? false : 'initial'}
            animate="animate"
            exit="exit"
            transition={{ duration: prefersReducedMotion ? 0.05 : 0.26, ease: [0.16, 1, 0.3, 1] }}
          onMouseEnter={() => !isPreview && setIsPaused(true)}
          onMouseLeave={() => !isPreview && setIsPaused(false)}
          onTouchStart={() => !isPreview && setIsPaused(true)}
          onTouchEnd={() => !isPreview && setIsPaused(false)}
          className={`relative z-10 w-full ${maxWidthClass} flex flex-col items-center select-none outline-none focus:outline-none`}
          style={{
            fontFamily: "'Inter', 'Noto Sans Bengali', -apple-system, BlinkMacSystemFont, sans-serif",
            outline: 'none',
          }}
        >
          {/* Main Card Container */}
          <div
            className={`relative w-full ${radiusClass} overflow-hidden flex flex-col ${isFullBanner
                ? `bg-transparent border-0 ${isPreview
                  ? 'shadow-[0_12px_28px_-4px_rgba(15,23,42,0.08),0_4px_10px_-2px_rgba(15,23,42,0.03)]'
                  : 'shadow-[0_12px_32px_-6px_rgba(0,0,0,0.22),0_4px_12px_-2px_rgba(0,0,0,0.12)]'
                }`
                : `bg-white text-slate-900 border-0 border-none outline-none ${isPreview
                  ? 'shadow-[0_12px_28px_-4px_rgba(15,23,42,0.06),0_4px_10px_-2px_rgba(15,23,42,0.03)]'
                  : 'shadow-2xl shadow-slate-950/20'
                } ${isMobileLayout ? 'max-h-[92vh]' : 'max-h-[90vh]'}`
              }`}
            style={{
              border: 'none',
              outline: 'none',
            }}
          >
            {/* Top 'X' Close Button: Completely borderless, no outline, no focus ring */}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close welcome popup"
              className={`absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-30 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-90 border-0 border-none outline-none focus:outline-none focus-visible:outline-none ring-0 focus:ring-0 focus-visible:ring-0 shadow-none ${isFullBanner
                  ? 'bg-black/25 hover:bg-black/40 text-white/90 hover:text-white'
                  : 'bg-slate-100/80 hover:bg-slate-200 text-slate-400 hover:text-slate-700'
                }`}
              style={{
                outline: 'none',
                boxShadow: 'none',
                border: 'none',
              }}
            >
              <X className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[1.75]" />
            </button>

            {/* Modal Content Switcher based on popupType */}
            <div className={isFullBanner ? 'w-full' : 'overflow-y-auto flex-1 overscroll-contain'}>
              {(activeType === 'banner_image' || activeType === 'notice_image') && (
                <BannerImageLayout
                  popup={popup}
                  accent={accent}
                  btnClasses={btnClasses}
                  btnInlineStyle={btnInlineStyle}
                  imageErrors={imageErrors}
                  setImageErrors={setImageErrors}
                  onCtaClick={handleCtaClick}
                  onClose={handleClose}
                  onDontShowAgain={handleDontShowAgainClick}
                />
              )}

              {activeType === 'offer_card' && (
                <OfferCardLayout
                  popup={popup}
                  accent={accent}
                  btnClasses={btnClasses}
                  btnInlineStyle={btnInlineStyle}
                  IconComponent={IconComponent}
                  imageErrors={imageErrors}
                  setImageErrors={setImageErrors}
                  onCtaClick={handleCtaClick}
                  onDontShowAgain={handleDontShowAgainClick}
                />
              )}

              {activeType === 'custom' && (
                <CustomLayout
                  popup={popup}
                  accent={accent}
                  btnClasses={btnClasses}
                  btnInlineStyle={btnInlineStyle}
                  IconComponent={IconComponent}
                  imageErrors={imageErrors}
                  setImageErrors={setImageErrors}
                  onCtaClick={handleCtaClick}
                  onClose={handleClose}
                  onDontShowAgain={handleDontShowAgainClick}
                />
              )}
            </div>

            {/* Bottom Countdown Timing Bar: Clean, balanced bar with smooth rounded moving tip */}
            {showProgress && (
              <div
                className="absolute bottom-0 left-0 right-0 z-20 h-[4px] overflow-hidden shrink-0 border-0 border-none outline-none"
                style={{
                  backgroundColor: 'rgba(0, 0, 0, 0.1)',
                  border: 'none',
                  outline: 'none',
                }}
              >
                <div
                  className="h-full rounded-r-full transition-none"
                  style={{
                    width: `${progress}%`,
                    backgroundColor: accent,
                  }}
                />
              </div>
            )}
          </div>

          {/* External "Don't show again" Text Layer (Subtle, professional secondary text) */}
          {isFullBanner && popup.showDontShowAgain !== false && (
            <div className="w-full flex justify-center mt-2">
              <button
                type="button"
                onClick={handleDontShowAgainClick}
                className={`text-[11.5px] sm:text-[12px] font-normal tracking-wide transition-colors cursor-pointer select-none bg-transparent border-0 border-none outline-none focus:outline-none focus-visible:outline-none ring-0 focus:ring-0 shadow-none p-0 ${isPreview ? 'text-slate-400 hover:text-slate-600' : 'text-white/60 hover:text-white/90'
                  }`}
                style={{
                  outline: 'none',
                  border: 'none',
                  boxShadow: 'none',
                }}
              >
                {popup.dontShowAgainText || "Don't show again"}
              </button>
            </div>
          )}
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
  );
};

// ============================================================================
// Subtext Condition Highlighting Helper
// Increases font weight by 100 (500 -> 600 / font-semibold) and applies blue color
// ============================================================================
export const renderSubtextWithHighlight = (
  text?: string,
  accentColor: string = '#0160FD'
): React.ReactNode => {
  if (!text) return null;

  // Matches conditions like "5 products", "3 items", "৫টি পণ্য", "5টি", or markdown **text** (without including 'any')
  const HIGHLIGHT_SPLIT = /(\d+\s+[a-zA-Z]+|[০-৯0-9]+টি\s+পণ্য|[০-৯0-9]+টি|\*\*.*?\*\*)/gi;
  const IS_HIGHLIGHT = /^(\d+\s+[a-zA-Z]+|[০-৯0-9]+টি\s+পণ্য|[০-৯0-9]+টি|\*\*.*?\*\*)$/i;

  const parts = text.split(HIGHLIGHT_SPLIT);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (IS_HIGHLIGHT.test(part)) {
      const clean = part.replace(/^\*\*|\*\*$/g, '');
      return (
        <span
          key={idx}
          className="font-semibold text-blue-600 inline"
          style={{
            color: accentColor || '#0160FD',
            fontWeight: 600,
          }}
        >
          {clean}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
};

// ============================================================================
// Highlight Text Parser (Smart extractor for amount & sub-label e.g. "৳500 Discount")
// Handles single unified string, "amount | label", or currency/number tokens
// ============================================================================
export interface ParsedHighlightText {
  amount: string;
  label: string;
}

export const parseHighlightText = (rawText?: string, explicitLabel?: string): ParsedHighlightText => {
  if (!rawText) return { amount: '', label: '' };
  if (explicitLabel && explicitLabel.trim()) {
    return { amount: rawText.trim(), label: explicitLabel.trim() };
  }

  const trimmed = rawText.trim();
  if (!trimmed) return { amount: '', label: '' };

  // Explicit delimiter support: "৳500 | Discount" or "৳500 / Discount"
  if (trimmed.includes('|')) {
    const [amt, ...lbl] = trimmed.split('|');
    return { amount: amt.trim(), label: lbl.join('|').trim() };
  }

  // Regex to detect currency token, number, or percentage:
  // e.g. ৳500, ৳ 500, ৳৫০০, $50, 50%, 500 Tk, BDT 1000, etc.
  const AMOUNT_REGEX = /((?:[৳$€£]|BDT|Tk\.?|TK)?\s*[০-৯0-9]+(?:[.,][০-৯0-9]+)?\s*(?:%|Tk\.?|BDT)?)/i;
  const match = trimmed.match(AMOUNT_REGEX);

  if (match && match[0]) {
    const amount = match[0].trim();
    let label = trimmed.replace(match[0], '').trim();
    // Clean up leading/trailing separators
    label = label.replace(/^[-–—:/|]+|[-–—:/|]+$/g, '').trim();
    if (label) {
      return { amount, label };
    }
    return { amount, label: '' };
  }

  // Fallback: if no currency or digits found, split by first space if present
  const parts = trimmed.split(/\s+/);
  if (parts.length > 1) {
    return { amount: parts[0], label: parts.slice(1).join(' ') };
  }

  return { amount: trimmed, label: '' };
};

// ============================================================================
// Layout 1: Offer Card Layout (Reference design rendered in UniqDrop theme)
// ============================================================================
interface SubLayoutProps {
  popup: WelcomePopupSettings;
  accent: string;
  btnClasses: string;
  btnInlineStyle: React.CSSProperties;
  IconComponent?: React.ComponentType<{ className?: string }>;
  imageErrors: Record<string, boolean>;
  setImageErrors: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  onCtaClick: (e: React.MouseEvent, link?: string) => void;
  onClose?: () => void;
  onDontShowAgain?: (e?: React.MouseEvent) => void;
}

const OfferCardLayout: React.FC<SubLayoutProps> = ({
  popup,
  accent,
  btnClasses,
  btnInlineStyle,
  IconComponent = Gift,
  imageErrors,
  setImageErrors,
  onCtaClick,
  onDontShowAgain,
}) => {
  const items = (popup.productGrid || []).slice(0, 6);

  return (
    <div className="px-5 pt-6 pb-5 sm:px-6 sm:pt-7 sm:pb-6 flex flex-col items-center text-center">
      {/* Top Floating Glowing Icon */}
      <div
        className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3 transition-transform hover:scale-105"
        style={{
          backgroundColor: `${accent}15`,
          color: accent,
          border: `1px solid ${accent}30`,
          boxShadow: `0 0 18px 2px ${accent}25, 0 0 8px 1px ${accent}30`,
        }}
      >
        <IconComponent className="w-6 h-6" />
      </div>

      {/* Badge Tag */}
      {popup.badge && (
        <span
          className="inline-flex items-center gap-1 text-[12px] font-semibold tracking-wide uppercase px-2.5 py-0.5 rounded-full mb-2"
          style={{
            backgroundColor: `${accent}12`,
            color: accent,
          }}
        >
          {popup.badge}
        </span>
      )}

      {/* Main Headline */}
      <h2
        id="welcome-popup-headline"
        className="text-[20px] sm:text-[23px] font-extrabold text-slate-900 tracking-tight leading-snug break-words max-w-full"
      >
        {popup.headline || 'নিজের কম্বো বানান'}
      </h2>

      {/* Highlight Text Pill (matching reference pill structure in project theme) */}
      {popup.highlightText && (() => {
        const { amount, label } = parseHighlightText(popup.highlightText);
        if (!amount && !label) return null;

        const currencyMatch = amount.match(/^([৳$€£]|BDT|Tk\.?|TK)\s*/i);
        const currencySymbol = currencyMatch ? currencyMatch[1] : '';
        const amountDigits = currencyMatch ? amount.slice(currencyMatch[0].length).trim() : amount;

        return (
          <div className="my-3 sm:my-3.5 flex justify-center">
            <div
              className="inline-flex items-baseline gap-2.5 sm:gap-3 px-6 py-3 sm:px-7 sm:py-3.5 rounded-2xl transition-all shadow-md select-none"
              style={{
                backgroundColor: accent,
                color: '#ffffff',
                boxShadow: `0 8px 26px -3px ${accent}55, 0 3px 10px -2px ${accent}35`,
              }}
            >
              {currencySymbol ? (
                <span className="inline-flex items-baseline tracking-tight leading-none">
                  <span
                    className="text-[25px] sm:text-[29px] font-semibold mr-0.5 select-none"
                    style={{ fontWeight: 600 }}
                  >
                    {currencySymbol}
                  </span>
                  <span
                    className="text-[30px] sm:text-[35px] font-extrabold select-none tracking-tight leading-none"
                    style={{ fontWeight: 800 }}
                  >
                    {amountDigits}
                  </span>
                </span>
              ) : (
                <span
                  className="text-[30px] sm:text-[35px] font-extrabold tracking-tight leading-none select-none"
                  style={{ fontWeight: 800 }}
                >
                  {amount}
                </span>
              )}
              {label && (
                <span
                  className="text-[14px] sm:text-[16px] font-semibold leading-none tracking-normal opacity-95 select-none"
                  style={{ fontWeight: 600 }}
                >
                  {label}
                </span>
              )}
            </div>
          </div>
        );
      })()}

      {/* Subtext */}
      {popup.subtext && (
        <p className="text-[13px] sm:text-[14px] text-slate-600 font-medium mb-3.5 max-w-sm leading-relaxed break-words">
          {renderSubtextWithHighlight(popup.subtext, accent)}
        </p>
      )}

      {/* Product Showcase Grid (Up to 6 items in 2x3 or 3x2 responsive grid) */}
      {items.length > 0 && (
        <div className="w-full grid grid-cols-3 gap-2 sm:gap-2.5 mb-3.5">
          {items.map((item, idx) => {
            const hasError = imageErrors[item.id || idx];
            const safeItemImage = sanitizeSafePopupImageUrl(item.image);
            return (
              <div
                key={item.id || idx}
                onClick={(e) => onCtaClick(e, item.link || popup.ctaLink || '/shop')}
                className="group relative aspect-square bg-slate-50 rounded-xl border border-slate-200/80 overflow-hidden flex items-center justify-center cursor-pointer transition-all hover:border-blue-400 hover:shadow-md"
              >
                {!hasError && safeItemImage ? (
                  <img
                    src={safeItemImage}
                    alt={item.title || `Offer Item ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    onError={() =>
                      setImageErrors((prev) => ({ ...prev, [item.id || idx]: true }))
                    }
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center p-2 text-slate-400">
                    <Package className="w-6 h-6 mb-1 text-slate-300" />
                    <span className="text-[10px] font-medium text-slate-400 line-clamp-1">
                      {item.title || 'Product'}
                    </span>
                  </div>
                )}
                {item.badge && (
                  <span className="absolute top-1 left-1 bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-md shadow-xs">
                    {item.badge}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

        {/* Primary CTA Button */}
        <button
          type="button"
          onClick={(e) => onCtaClick(e, popup.ctaLink || '/shop')}
          className={`w-full py-2.5 sm:py-3 px-5 rounded-xl font-bold text-[14px] sm:text-[15px] flex items-center justify-center gap-2 transition-all cursor-pointer ${btnClasses}`}
          style={btnInlineStyle}
        >
          <span>{popup.ctaText || 'পণ্য বেছে নিন'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

      {/* "Don't show again" Action Link */}
      {popup.showDontShowAgain !== false && (
        <button
          type="button"
          onClick={onDontShowAgain}
          className="mt-2.5 text-[11.5px] sm:text-[12px] text-slate-400 hover:text-slate-600 font-medium transition-all cursor-pointer select-none py-1 px-3 rounded-lg hover:bg-slate-100/80 inline-flex items-center justify-center gap-1.5 group"
        >
          <span className="underline underline-offset-[3px] decoration-slate-300 group-hover:decoration-slate-500">
            {popup.dontShowAgainText || "Don't show again"}
          </span>
        </button>
      )}
    </div>
  );
};

// ============================================================================
// Layout 2: Banner Image Layout
// ============================================================================
const BannerImageLayout: React.FC<SubLayoutProps> = ({
  popup,
  accent,
  btnClasses,
  btnInlineStyle,
  imageErrors,
  setImageErrors,
  onCtaClick,
  onDontShowAgain,
}) => {
  const hasError = imageErrors['banner'];
  const fitMode = popup.bannerFit || 'cover';
  const isFullBanner = (popup.bannerMode || 'full') === 'full';
  const safeBannerSrc = sanitizeSafePopupImageUrl(popup.bannerImage);

  // Mode 1: Pure Graphic Flyer (Full Banner with redirect link)
  if (isFullBanner) {
    const bannerRedirect = sanitizeSafePopupLink(popup.bannerLink);
    const isClickable = Boolean(bannerRedirect);

    return (
      <div
        onClick={isClickable ? (e) => onCtaClick(e, bannerRedirect) : undefined}
        className={`relative w-full overflow-hidden group flex items-center justify-center bg-transparent select-none ${
          isClickable ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        {!hasError && safeBannerSrc ? (
          <img
            src={safeBannerSrc}
            alt={popup.bannerAlt || 'Promotional Offer Flyer'}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            onError={() => setImageErrors((prev) => ({ ...prev, banner: true }))}
            className={`w-full h-auto max-h-[78vh] sm:max-h-[610px] block transition-transform duration-300 group-hover:scale-[1.01] ${fitMode === 'contain' ? 'object-contain' : 'object-cover'
              }`}
          />
        ) : (
          <div className="w-full aspect-[2/3] max-h-[515px] flex flex-col items-center justify-center p-6 text-slate-400 bg-slate-50 text-center">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3 shadow-2xs">
              <ImageIcon className="w-7 h-7" />
            </div>
            <p className="text-sm font-semibold text-slate-700">Full Banner Flyer</p>
            <p className="text-xs text-slate-400 mt-1 max-w-xs leading-relaxed">
              Upload a promotional flyer image (e.g. 800 × 1200px or 800 × 1000px)
            </p>
          </div>
        )}
      </div>
    );
  }

  // Mode 2: Banner Image with Content (Banner at top, text & buttons below)
  const bannerRedirect = sanitizeSafePopupLink(popup.bannerLink);
  const isImageClickable = Boolean(bannerRedirect);

  return (
    <div className="flex flex-col">
      {/* Banner Image Container */}
      <div
        onClick={isImageClickable ? (e) => onCtaClick(e, bannerRedirect) : undefined}
        className={`relative w-full aspect-[16/11] sm:aspect-[16/10] bg-slate-100 overflow-hidden ${
          isImageClickable ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        {!hasError && safeBannerSrc ? (
          <img
            src={safeBannerSrc}
            alt={popup.bannerAlt || popup.headline || 'Special Promotional Offer'}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            onError={() => setImageErrors((prev) => ({ ...prev, banner: true }))}
            className={`w-full h-full transition-transform duration-300 hover:scale-102 ${fitMode === 'contain' ? 'object-contain p-2' : 'object-cover'
              }`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-slate-400 bg-slate-50">
            <Sparkles className="w-8 h-8 mb-1.5 text-slate-300" />
            <p className="text-xs font-semibold text-slate-400">Banner Image</p>
          </div>
        )}
      </div>

      {/* Optional Headline & CTA Footer */}
      {(popup.badge || popup.headline || popup.ctaText) && (
        <div className="p-4 sm:p-5 flex flex-col items-center text-center">
          {popup.badge && (
            <p className="text-[12px] sm:text-[13px] font-medium text-slate-500 mb-1 leading-normal">
              {popup.badge}
            </p>
          )}
          {popup.headline && (
            <h2
              id="welcome-popup-headline"
              className="text-[17px] sm:text-[19px] font-extrabold text-slate-900 tracking-tight mb-1"
            >
              {popup.headline}
            </h2>
          )}
          {popup.subtext && (
            <p className="text-[12px] sm:text-[13px] text-slate-600 font-medium mb-3 max-w-sm leading-relaxed whitespace-pre-line">
              {popup.subtext}
            </p>
          )}
          {popup.ctaText && (
            <button
              type="button"
              onClick={(e) => onCtaClick(e, popup.ctaLink || '/shop')}
              className={`w-full py-2.5 px-4 rounded-xl font-bold text-[14px] flex items-center justify-center gap-2 cursor-pointer ${btnClasses}`}
              style={btnInlineStyle}
            >
              <span>{popup.ctaText}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {/* Action Link for Don't show again */}
          {popup.showDontShowAgain !== false && (
            <button
              type="button"
              onClick={onDontShowAgain}
              className="mt-2.5 text-[11.5px] sm:text-[12px] text-slate-400 hover:text-slate-600 font-medium transition-all cursor-pointer select-none py-1 px-3 rounded-lg hover:bg-slate-100/80 inline-flex items-center justify-center gap-1.5 group"
            >
              <span className="underline underline-offset-[3px] decoration-slate-300 group-hover:decoration-slate-500">
                {popup.dontShowAgainText || "Don't show again"}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// Layout 3: Custom Layout
// ============================================================================
const CustomLayout: React.FC<SubLayoutProps> = ({
  popup,
  accent,
  btnClasses,
  btnInlineStyle,
  IconComponent = Gift,
  imageErrors,
  setImageErrors,
  onCtaClick,
  onDontShowAgain,
}) => {
  const items = (popup.productGrid || []).slice(0, 6);
  const safeBannerSrc = sanitizeSafePopupImageUrl(popup.bannerImage);
  const hasBanner = Boolean(safeBannerSrc && !imageErrors['custom-banner']);
  const safeBannerLink = sanitizeSafePopupLink(popup.bannerLink);
  const bannerFitClass = popup.bannerFit === 'contain' ? 'object-contain' : 'object-cover';

  return (
    <div className="flex flex-col">
      {hasBanner && (
        <div
          onClick={safeBannerLink ? (e) => onCtaClick(e, safeBannerLink) : undefined}
          className={`relative w-full h-32 sm:h-40 bg-slate-100 overflow-hidden ${safeBannerLink ? 'cursor-pointer' : ''}`}
        >
          <img
            src={safeBannerSrc}
            alt={popup.bannerAlt || 'Custom Popup Banner'}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            onError={() => setImageErrors((prev) => ({ ...prev, 'custom-banner': true }))}
            className={`w-full h-full ${bannerFitClass}`}
          />
        </div>
      )}

      <div className="p-5 sm:p-6 flex flex-col items-center text-center">
        {!hasBanner && (
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3"
            style={{
              backgroundColor: `${accent}15`,
              color: accent,
            }}
          >
            <IconComponent className="w-6 h-6" />
          </div>
        )}

        <h2
          id="welcome-popup-headline"
          className="text-[19px] sm:text-[22px] font-extrabold text-slate-900 tracking-tight leading-snug mb-2"
        >
          {popup.headline}
        </h2>

        {popup.highlightText && (() => {
          const { amount, label } = parseHighlightText(popup.highlightText);
          if (!amount && !label) return null;

          const currencyMatch = amount.match(/^([৳$€£]|BDT|Tk\.?|TK)\s*/i);
          const currencySymbol = currencyMatch ? currencyMatch[1] : '';
          const amountDigits = currencyMatch ? amount.slice(currencyMatch[0].length).trim() : amount;

          return (
            <div className="mb-3 flex justify-center">
              <div
                className="inline-flex items-baseline gap-2 px-5 py-2.5 sm:px-6 sm:py-3 rounded-xl transition-all shadow-sm select-none"
                style={{
                  backgroundColor: accent,
                  color: '#ffffff',
                  boxShadow: `0 6px 18px -2px ${accent}45`,
                }}
              >
                {currencySymbol ? (
                  <span className="inline-flex items-baseline tracking-tight leading-none">
                    <span
                      className="text-[20px] sm:text-[23px] font-semibold mr-0.5 select-none"
                      style={{ fontWeight: 600 }}
                    >
                      {currencySymbol}
                    </span>
                    <span
                      className="text-[24px] sm:text-[28px] font-extrabold select-none tracking-tight leading-none"
                      style={{ fontWeight: 800 }}
                    >
                      {amountDigits}
                    </span>
                  </span>
                ) : (
                  <span
                    className="text-[24px] sm:text-[28px] font-extrabold tracking-tight leading-none select-none"
                    style={{ fontWeight: 800 }}
                  >
                    {amount}
                  </span>
                )}
                {label && (
                  <span
                    className="text-[13px] sm:text-[14px] font-semibold leading-none tracking-normal opacity-95 select-none"
                    style={{ fontWeight: 600 }}
                  >
                    {label}
                  </span>
                )}
              </div>
            </div>
          );
        })()}

        {popup.subtext && (
          <p className="text-[13px] text-slate-600 font-medium mb-3.5 leading-relaxed max-w-sm whitespace-pre-line">
            {popup.subtext}
          </p>
        )}

        {/* Product Grid if present */}
        {items.length > 0 && (
          <div className="w-full grid grid-cols-3 gap-2 mb-3.5">
            {items.map((item, idx) => {
              const safeItemImg = sanitizeSafePopupImageUrl(item.image);
              return (
              <div
                key={item.id || idx}
                onClick={(e) => onCtaClick(e, item.link || popup.ctaLink || '/shop')}
                className="aspect-square bg-slate-50 rounded-xl border border-slate-200/80 overflow-hidden cursor-pointer hover:border-blue-400 transition-all"
              >
                {!imageErrors[item.id || idx] && safeItemImg ? (
                  <img
                    src={safeItemImg}
                    alt={item.title || `Item ${idx}`}
                    loading="lazy"
                    decoding="async"
                    onError={() =>
                      setImageErrors((prev) => ({ ...prev, [item.id || idx]: true }))
                    }
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-300">
                    <Package className="w-5 h-5" />
                  </div>
                )}
              </div>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={(e) => onCtaClick(e, popup.ctaLink || '/shop')}
          className={`w-full py-2.5 px-4 rounded-xl font-bold text-[14px] flex items-center justify-center gap-2 cursor-pointer ${btnClasses}`}
          style={btnInlineStyle}
        >
          <span>{popup.ctaText || 'Learn More'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        {/* "Don't show again" Action Link */}
        {popup.showDontShowAgain !== false && (
          <button
            type="button"
            onClick={onDontShowAgain}
            className="mt-2.5 text-[11.5px] sm:text-[12px] text-slate-400 hover:text-slate-600 font-medium transition-all cursor-pointer select-none py-1 px-3 rounded-lg hover:bg-slate-100/80 inline-flex items-center justify-center gap-1.5 group"
          >
            <span className="underline underline-offset-[3px] decoration-slate-300 group-hover:decoration-slate-500">
              {popup.dontShowAgainText || "Don't show again"}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};

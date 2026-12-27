import React from 'react';
import { useShop, findProductFromUrl } from '../../context/ShopContext';
import {
  Instagram,
} from 'lucide-react';
import { TickerMarquee } from '../common/TickerMarquee';
import { navigateStorefrontRoute } from '../../utils/navigation';
import {
  isSafeNoticeLink,
  safeGradientOrFallback,
  DEFAULT_BADGE_GRADIENT,
} from '../../utils/topbarValidation';
import { sanitizeOptionalSocialUrl } from '../../utils/socialValidation';

export const TopBar: React.FC = () => {
  const {
    settings,
    products,
    openProductDetail,
    navigateToCategory,
    navigateToCollection,
    setActiveTab,
  } = useShop();

  if (settings?.showTopBar === false) {
    return null;
  }

  const formatDisplayPhone = (raw: string, fallback: string) => {
    const str = (raw || fallback).trim();
    if (!str) return fallback;
    return str;
  };

  const getWhatsappDigits = (raw: string, fallback: string) => {
    let str = (raw || fallback).replace(/\D/g, '');
    if (!str.startsWith('88') && str.length === 11) {
      str = '88' + str;
    }
    return str;
  };

  const displayPhone = formatDisplayPhone(settings?.phone || settings?.supportPhone || '', '+8801914575749');
  const displayWhatsapp = formatDisplayPhone(settings?.whatsapp || settings?.phone || '', '+8801730655679');
  const whatsappClean = getWhatsappDigits(settings?.whatsapp || settings?.phone || '', '8801730655679');

  const facebookUrl = sanitizeOptionalSocialUrl(settings?.facebookUrl);
  const instagramUrl = sanitizeOptionalSocialUrl(settings?.instagramUrl);
  const tiktokUrl = sanitizeOptionalSocialUrl(settings?.tiktokUrl);
  const youtubeUrl = sanitizeOptionalSocialUrl(settings?.youtubeUrl);
  const hasAnySocialLink = Boolean(facebookUrl || instagramUrl || tiktokUrl || youtubeUrl);

  const storeName = settings?.storeName || 'UniqDrop';
  const fullNotice = settings?.announcementText || `🎉 Welcome to ${storeName}! Fast Cash on Delivery across all Bangladesh | Extra 10% OFF with code UNIQ10`;
  const laptopNotice = fullNotice.includes('|') ? fullNotice.split('|')[0].trim() : fullNotice;
  const compactNotice = laptopNotice.includes('!') ? laptopNotice.split('!')[0].trim() + '!' : laptopNotice;

  // Breaking News / Ticker Notice settings (sanitized against XSS & CSS injection — TB-01)
  const isTickerMode = settings?.topbarMode === 'ticker' || (settings?.topbarMode === undefined && settings?.showBreakingNotice === true);
  const showTickerOnMobile = settings?.breakingNoticeShowOnMobile !== false;
  const breakingNoticeText = (settings?.breakingNoticeText || '').trim() || 'প্রি-অর্ডার চলছে — আগাম বুকিং দিন, সীমিত স্টক! সারা দেশে ক্যাশ অন ডেলিভারি';
  const breakingNoticeBadgeText = (settings?.breakingNoticeBadgeText || '').trim() || 'ব্রেকিং নিউজ';
  const breakingNoticeBadgeGradient = safeGradientOrFallback(settings?.breakingNoticeBadgeGradient, DEFAULT_BADGE_GRADIENT);
  const breakingNoticeIcon = settings?.breakingNoticeIcon !== undefined ? settings.breakingNoticeIcon : '📢';
  const breakingNoticePulseDot = settings?.breakingNoticePulseDot !== false;
  const breakingNoticeSpeed = settings?.breakingNoticeSpeed || 'normal';
  const rawNoticeLink = (settings?.breakingNoticeLink || '').trim();
  const breakingNoticeLink = rawNoticeLink && isSafeNoticeLink(rawNoticeLink) ? rawNoticeLink : '';
  const isExternalNoticeLink =
    breakingNoticeLink.startsWith('http://') || breakingNoticeLink.startsWith('https://');

  const renderBreakingNoticeCapsule = () => {
    const capsuleBorderLayer = breakingNoticeBadgeGradient.includes('gradient(')
      ? breakingNoticeBadgeGradient
      : `linear-gradient(${breakingNoticeBadgeGradient}, ${breakingNoticeBadgeGradient})`;
    const content = (
      <div
        className={`relative flex items-center border-[1.5px] border-transparent rounded-[14px] sm:rounded-[16px] p-0.5 pr-3 sm:pr-4 select-none overflow-hidden h-[39px] sm:h-[43px] w-full max-w-[1320px] shadow-[0_0_12px_rgba(255,42,109,0.2)] transition-all duration-300 ${breakingNoticeLink ? 'cursor-pointer hover:shadow-[0_0_16px_rgba(255,42,109,0.35)]' : ''
          }`}
        style={{
          backgroundImage: `linear-gradient(#ffffff, #ffffff), ${capsuleBorderLayer}`,
          backgroundOrigin: 'border-box',
          backgroundClip: 'padding-box, border-box',
        }}
      >
        {/* Left Badge with Gradient */}
        <div
          className="relative flex items-center justify-center gap-1.5 ml-[2px] px-[12px] sm:px-[14px] h-[28px] sm:h-[32px] rounded-[10px] sm:rounded-[12px] text-white font-semibold text-[14px] sm:text-[15px] shrink-0 select-none shadow-xs text-center"
          style={{ background: breakingNoticeBadgeGradient }}
        >
          {breakingNoticePulseDot && (
            <span className="relative flex h-2 w-2 items-center justify-center shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white"></span>
            </span>
          )}
          {breakingNoticeIcon && breakingNoticeIcon !== 'none' && (
            <span className="text-[13px] sm:text-[15px] leading-none shrink-0 flex items-center justify-center" aria-hidden="true">
              {breakingNoticeIcon}
            </span>
          )}
          <span className="whitespace-nowrap tracking-tight font-semibold text-center leading-none flex items-center justify-center">
            {breakingNoticeBadgeText}
          </span>
        </div>

        {/* Ticker marquee text across the full width */}
        <TickerMarquee
          text={breakingNoticeText}
          speed={breakingNoticeSpeed}
        />
      </div>
    );

    if (breakingNoticeLink) {
      return (
        <a
          href={breakingNoticeLink}
          target={isExternalNoticeLink ? '_blank' : undefined}
          rel={isExternalNoticeLink ? 'noopener noreferrer' : undefined}
          onClick={(e) => {
            if (!isExternalNoticeLink && !e.ctrlKey && !e.metaKey && e.button === 0) {
              e.preventDefault();
              navigateStorefrontRoute(breakingNoticeLink, {
                products,
                findProductFromUrl,
                openProductDetail,
                navigateToCategory,
                navigateToCollection,
                setActiveTab,
              });
            }
          }}
          className="block no-underline w-full max-w-full"
          title={breakingNoticeText}
        >
          {content}
        </a>
      );
    }
    return content;
  };

  // 1. Full-Width Pure Breaking News Notice Mode
  if (isTickerMode) {
    return (
      <div
        style={{
          backgroundColor: 'var(--brand-topbar-bg, #0052d4)',
          color: 'var(--brand-topbar-text, #ffffff)',
        }}
        className={`w-full py-2 sm:py-2 select-none overflow-hidden transition-colors ${showTickerOnMobile ? '' : 'hidden sm:block'
          }`}
      >
        <div className="max-w-[1320px] mx-auto px-3 sm:px-4 flex items-center justify-center w-full box-border">
          {renderBreakingNoticeCapsule()}
        </div>
      </div>
    );
  }

  // 2. Standard Topbar Mode (Announcement on Left, Contacts & Socials on Right)
  return (
    <div
      style={{
        backgroundColor: 'var(--brand-topbar-bg, #0052d4)',
        color: 'var(--brand-topbar-text, #ffffff)',
      }}
      className="w-full text-[11px] sm:text-xs py-1.5 sm:py-1.5 border-b border-black/10 font-medium tracking-wide transition-colors select-none overflow-hidden"
    >
      <div className="max-w-[1320px] mx-auto px-3 sm:px-4 flex items-center justify-between gap-1 sm:gap-4 w-full box-border">
        {/* Left Side: Announcement Text (Tablet & Desktop) */}
        <div className="hidden sm:flex items-center gap-1.5 min-w-0" style={{ color: 'inherit' }}>
          {/* Small Screens (sm to lg): Short notice with clean truncation */}
          <span className="font-semibold block lg:hidden text-[11px] sm:text-xs whitespace-nowrap truncate max-w-[260px]" style={{ color: 'inherit' }}>
            {compactNotice}
          </span>

          {/* Laptop Screens (lg to xl): Primary notice phrase */}
          <span className="font-medium hidden lg:block xl:hidden text-[11px] lg:text-xs whitespace-nowrap truncate" style={{ color: 'inherit' }}>
            {laptopNotice}
          </span>

          {/* Full Screen Desktop (xl+): Full notice */}
          <span className="font-medium hidden xl:block whitespace-nowrap text-[11px] lg:text-xs" style={{ color: 'inherit' }}>
            {fullNotice}
          </span>
        </div>

        {/* Right Side: Support Phone, WhatsApp Number & Social Media Icons */}
        <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-3.5 sm:shrink-0 w-full sm:w-auto sm:mr-0 sm:ml-auto max-w-full">
          {/* Support Phone Number - ALWAYS VISIBLE */}
          <a
            href={`tel:${displayPhone.replace(/\s+/g, '')}`}
            className="flex items-center gap-1 min-[340px]:gap-1.5 opacity-95 hover:opacity-100 transition-opacity shrink-0"
            style={{ color: 'inherit' }}
            title={`Call Support: ${displayPhone}`}
          >
            <svg
              className="w-3 h-3 min-[360px]:w-3.5 min-[360px]:h-3.5 sm:w-4 sm:h-4 fill-current shrink-0"
              viewBox="0 0 24 24"
            >
              <path d="M6.62 10.79a15.053 15.053 0 006.59 6.59l2.2-2.2a1 1 0 011.06-.24c1.12.37 2.33.57 3.53.57a1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.2.2 2.41.57 3.53a1 1 0 01-.25 1.06l-2.2 2.2z" />
            </svg>
            <span
              className="font-semibold text-[11px] sm:text-xs inline-block tracking-tight sm:tracking-normal whitespace-nowrap"
              style={{ color: 'inherit' }}
            >
              {displayPhone}
            </span>
          </a>

          <span className="opacity-25 text-[11px] sm:text-xs select-none shrink-0" aria-hidden="true" style={{ color: 'inherit' }}>|</span>

          {/* WhatsApp Number - ALWAYS VISIBLE */}
          <a
            href={`https://wa.me/${whatsappClean}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 min-[340px]:gap-1.5 opacity-95 hover:opacity-100 transition-opacity shrink-0"
            style={{ color: 'inherit' }}
            title={`Chat on WhatsApp: ${displayWhatsapp}`}
          >
            <svg
              className="w-3 h-3 min-[360px]:w-3.5 min-[360px]:h-3.5 sm:w-4 sm:h-4 fill-current shrink-0"
              viewBox="0 0 24 24"
            >
              <path d="M12.011 0C5.384 0 0 5.385 0 12.012c0 2.116.552 4.172 1.6 5.981L.055 24l6.183-1.62a11.982 11.982 0 005.773 1.488h.005c6.626 0 12.011-5.385 12.011-12.012C24 5.385 18.636 0 12.011 0zm6.99 17.004c-.288.811-1.42 1.484-2.348 1.684-.633.136-1.458.243-4.238-.913-3.558-1.478-5.852-5.093-6.03-5.331-.177-.238-1.442-1.92-1.442-3.662 0-1.742.91-2.598 1.233-2.951.324-.353.708-.442.943-.442.235 0 .471.002.678.012.218.01.511-.083.797.603.288.687.973 2.381 1.058 2.553.085.172.142.374.028.601-.113.228-.171.37-.342.571-.171.2-.361.447-.516.6-.172.171-.351.357-.151.7.201.343.89 1.469 1.91 2.379 1.313 1.171 2.42 1.534 2.763 1.706.343.172.544.143.744-.086.2-.228.857-1.002 1.086-1.345.228-.343.457-.285.771-.171.314.114 1.999.943 2.342 1.114.343.171.571.257.657.4.086.143.086.828-.202 1.639z" />
            </svg>
            <span
              className="font-semibold text-[11px] sm:text-xs inline-block tracking-tight sm:tracking-normal whitespace-nowrap"
              style={{ color: 'inherit' }}
            >
              {displayWhatsapp}
            </span>
          </a>

          {hasAnySocialLink && (
            <>
              <span className="opacity-25 text-[11px] sm:text-xs select-none shrink-0" aria-hidden="true" style={{ color: 'inherit' }}>|</span>

              {/* Social Media Links (only rendered when configured — SM-04) */}
              <div className="flex items-center gap-0.5 min-[360px]:gap-1 sm:gap-2 shrink-0">
                {facebookUrl && (
                  <a
                    href={facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Facebook"
                    title="Facebook"
                    className="p-0.5 min-[380px]:p-1 opacity-90 hover:opacity-100 hover:bg-black/10 rounded-md transition-all flex items-center justify-center shrink-0"
                    style={{ color: 'inherit' }}
                  >
                    <svg className="w-3 h-3 min-[360px]:w-3.5 min-[360px]:h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" viewBox="0 0 24 24">
                      <path d="M9 8H6v4h3v12h5V12h3.642L18 8h-4V6.333C14 5.374 14.5 5 15.5 5H18V0h-3.808C10.592 0 9 1.583 9 4.615V8z" />
                    </svg>
                  </a>
                )}

                {instagramUrl && (
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                    title="Instagram"
                    className="p-0.5 min-[380px]:p-1 opacity-90 hover:opacity-100 hover:bg-black/10 rounded-md transition-all flex items-center justify-center shrink-0"
                    style={{ color: 'inherit' }}
                  >
                    <Instagram className="w-3 h-3 min-[360px]:w-3.5 min-[360px]:h-3.5 sm:w-4 sm:h-4 shrink-0" style={{ color: 'inherit' }} />
                  </a>
                )}

                {youtubeUrl && (
                  <a
                    href={youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="YouTube"
                    title="YouTube"
                    className="p-0.5 min-[380px]:p-1 opacity-90 hover:opacity-100 hover:bg-black/10 rounded-md transition-all flex items-center justify-center shrink-0"
                    style={{ color: 'inherit' }}
                  >
                    <svg className="w-3 h-3 min-[360px]:w-3.5 min-[360px]:h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" viewBox="0 0 24 24">
                      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                    </svg>
                  </a>
                )}

                {tiktokUrl && (
                  <a
                    href={tiktokUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="TikTok"
                    title="TikTok"
                    className="p-0.5 min-[380px]:p-1 opacity-90 hover:opacity-100 hover:bg-black/10 rounded-md transition-all flex items-center justify-center shrink-0"
                    style={{ color: 'inherit' }}
                  >
                    <svg className="w-3 h-3 min-[360px]:w-3.5 min-[360px]:h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" viewBox="0 0 24 24">
                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .56.04.83.12V9.37a6.26 6.26 0 0 0-1-.08 6.34 6.34 0 1 0 6.34 6.34V9.6a8.16 8.16 0 0 0 4.94 1.64V7.78a4.85 4.85 0 0 1-1-.09z" />
                    </svg>
                  </a>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

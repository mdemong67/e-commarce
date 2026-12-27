import React from 'react';
import { useShop } from '../../context/ShopContext';

// Official bKash PNG Logo Component
export const BKashLogo: React.FC<{ className?: string }> = ({ className = 'h-4 sm:h-5 w-auto' }) => (
  <img
    src="/bkash.png"
    alt="bKash"
    className={`object-contain inline-block shrink-0 ${className}`}
    style={{ maxHeight: '20px', width: 'auto' }}
  />
);

// Official Nagad PNG Logo Component
export const NagadLogo: React.FC<{ className?: string }> = ({ className = 'h-4 sm:h-5 w-auto' }) => (
  <img
    src="/nagad.png"
    alt="Nagad"
    className={`object-contain inline-block shrink-0 ${className}`}
    style={{ maxHeight: '20px', width: 'auto' }}
  />
);

// Official Rocket PNG Logo Component
export const RocketLogo: React.FC<{ className?: string }> = ({ className = 'h-4 sm:h-5 w-auto' }) => (
  <img
    src="/rocket.png"
    alt="Rocket"
    className={`object-contain inline-block shrink-0 ${className}`}
    style={{ maxHeight: '20px', width: 'auto' }}
  />
);

// Visa + Mastercard Dual Logo Component
export const CardsLogo: React.FC<{ className?: string }> = ({ className = 'h-4 sm:h-5 w-auto' }) => (
  <svg className={className} viewBox="0 0 130 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    {/* Mastercard Circles */}
    <g transform="translate(4, 6)">
      <circle cx="12" cy="14" r="11" fill="#EB001B" />
      <circle cx="24" cy="14" r="11" fill="#F79E1B" fillOpacity="0.9" />
      <path
        d="M18 5.23A10.94 10.94 0 0 0 14.3 14a10.94 10.94 0 0 0 3.7 8.77A10.94 10.94 0 0 0 21.7 14 10.94 10.94 0 0 0 18 5.23z"
        fill="#FF5F00"
      />
    </g>
    {/* Visa Text */}
    <text
      x="44"
      y="26"
      fill="#1A1F71"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="800"
      fontStyle="italic"
      fontSize="20"
    >
      VISA
    </text>
    {/* Cards divider / indicator */}
    <text
      x="92"
      y="24"
      fill="#64748B"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="700"
      fontSize="11"
    >
      / Card
    </text>
  </svg>
);

// Cash on Delivery SVG Logo Component
export const CashOnDeliveryLogo: React.FC<{ className?: string }> = ({ className = 'h-4 sm:h-5 w-auto' }) => (
  <svg className={className} viewBox="0 0 185 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    {/* Banknote & Box Icon */}
    <g transform="translate(2, 5)">
      <rect x="2" y="4" width="28" height="18" rx="3" fill="#059669" />
      <circle cx="16" cy="13" r="4" fill="#FFFFFF" fillOpacity="0.3" />
      <circle cx="16" cy="13" r="2.5" fill="#047857" />
      <path d="M5 8h2v2H5V8zm20 8h2v2h-2v-2z" fill="#D1FAE5" />
      <path d="M22 17l6 4v7l-6-4v-7z" fill="#047857" />
      <path d="M22 17l-6 4v7l6-4v-7z" fill="#059669" />
    </g>
    {/* Text */}
    <text
      x="36"
      y="26"
      fill="#059669"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="800"
      fontSize="16"
      letterSpacing="-0.3px"
    >
      Cash on Delivery
    </text>
  </svg>
);

// Footer Payment Badges Box Component (Renders all nicely styled white pills with official logos)
export const FooterPaymentBadges: React.FC = () => {
  const { settings } = useShop();

  const customLogos = Array.isArray(settings?.paymentMethodsLogos)
    ? settings.paymentMethodsLogos.filter((badge) => {
        const url = typeof badge === 'string' ? badge : badge?.url;
        return typeof url === 'string' && url.trim().length > 0;
      })
    : undefined;

  if (Array.isArray(customLogos) && customLogos.length > 0) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5 max-w-full">
        {customLogos.map((badge, idx) => {
          const id = typeof badge === 'string' ? `badge-${idx}` : badge.id || `badge-${idx}`;
          const name = typeof badge === 'string' ? `Payment ${idx + 1}` : badge.name || 'Payment Method';
          const url = (typeof badge === 'string' ? badge : badge.url).trim();

          if (url === 'built-in:bkash' || url === '/bkash.png') {
            return (
              <div
                key={id}
                title={name}
                className="bg-white hover:bg-slate-50 transition-all px-2.5 py-1 rounded-lg border border-slate-200/90 shadow-2xs flex items-center justify-center cursor-pointer shrink-0 h-7 sm:h-8"
              >
                <BKashLogo className="h-4 sm:h-5 w-auto" />
              </div>
            );
          }

          if (url === 'built-in:nagad' || url === '/nagad.png') {
            return (
              <div
                key={id}
                title={name}
                className="bg-white hover:bg-slate-50 transition-all px-2.5 py-1 rounded-lg border border-slate-200/90 shadow-2xs flex items-center justify-center cursor-pointer shrink-0 h-7 sm:h-8"
              >
                <NagadLogo className="h-4 sm:h-5 w-auto" />
              </div>
            );
          }

          if (url === 'built-in:rocket' || url === '/rocket.png') {
            return (
              <div
                key={id}
                title={name}
                className="bg-white hover:bg-slate-50 transition-all px-2.5 py-1 rounded-lg border border-slate-200/90 shadow-2xs flex items-center justify-center cursor-pointer shrink-0 h-7 sm:h-8"
              >
                <RocketLogo className="h-4 sm:h-5 w-auto" />
              </div>
            );
          }

          if (url === 'built-in:cards') {
            return (
              <div
                key={id}
                title={name}
                className="bg-white hover:bg-slate-50 transition-all px-2.5 py-1 rounded-lg border border-slate-200/90 shadow-2xs flex items-center justify-center cursor-pointer shrink-0 h-7 sm:h-8"
              >
                <CardsLogo className="h-4 sm:h-5 w-auto" />
              </div>
            );
          }

          if (url === 'built-in:cod') {
            return (
              <div
                key={id}
                title={name}
                className="bg-white hover:bg-slate-50 transition-all px-2.5 py-1 rounded-lg border border-emerald-400 shadow-2xs flex items-center justify-center cursor-pointer shrink-0 h-7 sm:h-8"
              >
                <CashOnDeliveryLogo className="h-4 sm:h-5 w-auto" />
              </div>
            );
          }

          return (
            <div
              key={id}
              title={name}
              className="bg-white hover:bg-slate-50 transition-all px-2.5 py-1 rounded-lg border border-slate-200/90 shadow-2xs flex items-center justify-center cursor-pointer shrink-0 h-7 sm:h-8"
            >
              <img
                src={url}
                alt={name}
                className="h-4 sm:h-5 w-auto max-w-[70px] sm:max-w-[85px] object-contain"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            </div>
          );
        })}
      </div>
    );
  }

  const ps = settings?.paymentSettings;
  const showBkash = ps ? Boolean(ps.bkash?.enabled) : true;
  const showNagad = ps ? Boolean(ps.nagad?.enabled) : true;
  const showRocket = ps ? Boolean(ps.rocket?.enabled) : false;
  const showSsl = ps ? Boolean(ps.sslcommerz?.enabled) : false;
  const showCod = ps ? ps.cod?.enabled !== false : true;
  const showFallbackAll = !showBkash && !showNagad && !showRocket && !showSsl && !showCod;

  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-full">
      {/* bKash */}
      {(showBkash || showFallbackAll) && (
        <div className="bg-white hover:bg-slate-50 transition-all px-2 py-1 rounded-lg border border-slate-200/90 shadow-2xs flex items-center justify-center cursor-pointer shrink-0 h-7 sm:h-8">
          <BKashLogo className="h-4 sm:h-5 w-auto" />
        </div>
      )}

      {/* Nagad */}
      {(showNagad || showFallbackAll) && (
        <div className="bg-white hover:bg-slate-50 transition-all px-2 py-1 rounded-lg border border-slate-200/90 shadow-2xs flex items-center justify-center cursor-pointer shrink-0 h-7 sm:h-8">
          <NagadLogo className="h-4 sm:h-5 w-auto" />
        </div>
      )}

      {/* Rocket */}
      {showRocket && (
        <div className="bg-white hover:bg-slate-50 transition-all px-2 py-1 rounded-lg border border-slate-200/90 shadow-2xs flex items-center justify-center cursor-pointer shrink-0 h-7 sm:h-8">
          <RocketLogo className="h-4 sm:h-5 w-auto" />
        </div>
      )}

      {/* Cards / Visa / Mastercard */}
      {showSsl && (
        <div className="bg-white hover:bg-slate-50 transition-all px-2 py-1 rounded-lg border border-slate-200/90 shadow-2xs flex items-center justify-center cursor-pointer shrink-0 h-7 sm:h-8">
          <CardsLogo className="h-4 sm:h-5 w-auto" />
        </div>
      )}

      {/* Cash on Delivery */}
      {(showCod || showFallbackAll) && (
        <div className="bg-white hover:bg-slate-50 transition-all px-2 py-1 rounded-lg border border-emerald-400 shadow-2xs flex items-center justify-center cursor-pointer shrink-0 h-7 sm:h-8">
          <CashOnDeliveryLogo className="h-4 sm:h-5 w-auto" />
        </div>
      )}
    </div>
  );
};

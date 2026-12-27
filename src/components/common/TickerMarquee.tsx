import React, { useRef, useState, useEffect, useMemo } from 'react';

interface TickerMarqueeProps {
  text?: string;
  speed?: 'slow' | 'normal' | 'fast' | 'superfast' | 'turbo' | string;
  className?: string;
  itemClassName?: string;
}

/**
 * TickerMarquee - MayonsBD-standard ultra-smooth continuous marquee.
 * 
 * Architecture:
 * - Uses MayonsBD's proven `padding-left: 100%` + `from: translateX(0)` to `to: translateX(-100%)` run.
 * - Loop reset happens completely off-screen: 100% physically impossible to jump, stutter, or flash mid-screen!
 * - Velocity-based duration calculation: constant pixels-per-second scrolling speed (70/110/160/220 px/s).
 * - Smooth edge fade via GPU mask-image (linear-gradient).
 * - Rotating gradient diamond separator between notices.
 * - Standard desktop font size 15px (`sm:text-[15px]`) with font-semibold (600).
 */
export const TickerMarquee: React.FC<TickerMarqueeProps> = React.memo(
  ({
    text = 'প্রি-অর্ডার চলছে — আগাম বুকিং দিন, সীমিত স্টক! সারা দেশে ক্যাশ অন ডেলিভারি',
    speed = 'normal',
    className = '',
    itemClassName = '',
  }) => {
    const cleanText = (text || '').trim() || 'প্রি-অর্ডার চলছে — আগাম বুকিং দিন, সীমিত স্টক! সারা দেশে ক্যাশ অন ডেলিভারি';
    const trackRef = useRef<HTMLDivElement>(null);
    const [duration, setDuration] = useState<number>(24);

    // Parse items if separated by '|' or repeat 2-3 times for single notice
    const items = useMemo(() => {
      const parts = cleanText
        .split('|')
        .map((p) => p.trim())
        .filter(Boolean);

      if (parts.length > 1) {
        return parts;
      }
      return [cleanText, cleanText, cleanText];
    }, [cleanText]);

    // MayonsBD velocity calculation: scrollWidth / speedPxPerSec
    useEffect(() => {
      const speedPxPerSec =
        speed === 'slow'
          ? 70
          : speed === 'fast'
            ? 160
            : speed === 'superfast' || speed === 'turbo'
              ? 220
              : 110;

      const updateDuration = () => {
        if (trackRef.current) {
          const scrollWidth = trackRef.current.scrollWidth;
          const calculated = Math.max(8, Math.round(scrollWidth / speedPxPerSec));
          setDuration(calculated);
        } else {
          const estimatedWidth = 1200 + cleanText.length * 10 * items.length;
          setDuration(Math.max(10, Math.round(estimatedWidth / speedPxPerSec)));
        }
      };

      updateDuration();

      window.addEventListener('resize', updateDuration);
      return () => window.removeEventListener('resize', updateDuration);
    }, [cleanText, speed, items.length]);

    return (
      <div className={`hl-w ticker-container ${className}`}>
        <div
          ref={trackRef}
          className="hl-t"
          style={{ animationDuration: `${duration}s` }}
        >
          {items.map((item, idx) => (
            <span key={idx} className="inline-flex items-center">
              {idx > 0 && <i className="hl-sep" aria-hidden="true" />}
              <span className={`text-slate-800 font-semibold text-[14px] sm:text-[15px] whitespace-nowrap tracking-tight leading-normal ${itemClassName}`}>
                {item}
              </span>
            </span>
          ))}
        </div>
      </div>
    );
  },
  (prev, next) =>
    prev.text === next.text &&
    prev.speed === next.speed &&
    prev.className === next.className &&
    prev.itemClassName === next.itemClassName
);

TickerMarquee.displayName = 'TickerMarquee';

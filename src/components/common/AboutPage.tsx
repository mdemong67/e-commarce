import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, ChevronRight, ShoppingBag } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { DEFAULT_ABOUT_PAGE } from '../../data/initialData';
import { isAboutSectionVisible, normalizeAboutPage, pickStoredAboutPage } from '../../utils/aboutPageValidation';
import { AboutIcon } from './aboutIcons';

const CONTAINER = 'max-w-[1320px] mx-auto px-3 sm:px-4';
const EYEBROW = 'text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em]';

// Literal class maps so Tailwind can statically detect every grid variant.
const TRUST_COLS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-5',
  6: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-6',
};
const FEATURE_COLS: Record<number, string> = {
  1: 'grid-cols-1 max-w-sm mx-auto',
  2: 'grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  6: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  7: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  8: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
};
const STEP_COLS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto',
  3: 'grid-cols-1 sm:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-1 sm:grid-cols-3 lg:grid-cols-5',
  6: 'grid-cols-1 sm:grid-cols-3 lg:grid-cols-6',
};

/** Subtle fade-up on scroll; disabled automatically for users who prefer reduced motion. */
const Reveal: React.FC<{ children: React.ReactNode; className?: string; delay?: number }> = ({
  children,
  className,
  delay = 0,
}) => {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
};

/**
 * Builds high-quality Lanczos-resampled Cloudinary src/srcSet for crisp,
 * anti-aliased rendering at 1x, 2x, and 3x display densities without browser
 * downscaling aliasing ("pixelated" edges). Non-Cloudinary URLs pass through as-is.
 */
const buildHdImageAttrs = (src: string, widths: number[] = [480, 920, 1380], sizes = '(max-width: 640px) 92vw, 460px') => {
  if (!src || !src.includes('res.cloudinary.com') || !src.includes('/image/upload/')) {
    return { src };
  }
  const [prefix, rest] = src.split('/image/upload/');
  if (!rest || /^(f_|q_|w_|c_|dpr_|ar_)/.test(rest)) {
    return { src };
  }
  const urlFor = (w: number) => `${prefix}/image/upload/f_auto,q_auto:best,c_limit,w_${w}/${rest}`;
  return {
    src: urlFor(widths[1] || widths[0]),
    srcSet: widths.map((w) => `${urlFor(w)} ${w}w`).join(', '),
    sizes,
  };
};

/** Clean, borderless high-resolution media block with a graceful branded fallback. */
const MediaCard: React.FC<{
  src?: string;
  alt: string;
  fit: 'contain' | 'cover';
  priority?: boolean;
  className?: string;
}> = ({ src, alt, fit, priority = false, className = '' }) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;
  const imgAttrs = showImage && src ? buildHdImageAttrs(src) : null;

  if (!showImage || !imgAttrs) {
    return (
      <div
        className={`relative w-full aspect-[4/3] overflow-hidden rounded-3xl border-0 shadow-none bg-slate-50/80 ${className}`}
      >
        <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <div className="absolute w-56 h-56 rounded-full bg-blue-100/40 blur-3xl" />
          <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-white flex items-center justify-center">
            <ShoppingBag className="w-9 h-9 sm:w-11 sm:h-11 text-blue-600" strokeWidth={1.6} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden border-0 shadow-none bg-transparent ${
        fit === 'cover' ? 'rounded-2xl sm:rounded-3xl' : ''
      } ${className}`}
    >
      <img
        {...imgAttrs}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onError={() => setFailedSrc(src || null)}
        style={{ imageRendering: 'auto' }}
        className={`w-full h-auto block border-0 outline-none shadow-none select-none ${
          fit === 'cover' ? 'rounded-2xl sm:rounded-3xl' : ''
        }`}
      />
    </div>
  );
};

/** Splits "Line one. Line two" (or explicit newlines) into two lines and appends the highlight. */
const renderSplitTitle = (title: string, highlight: string) => {
  const hl = highlight ? <span className="text-blue-600">{highlight}</span> : null;
  let line1 = '';
  let line2 = title;
  if (title.includes('\n')) {
    const parts = title.split('\n');
    line1 = parts[0];
    line2 = parts.slice(1).join(' ');
  } else if (title.includes('. ')) {
    const dot = title.indexOf('. ');
    line1 = title.slice(0, dot + 1);
    line2 = title.slice(dot + 2);
  }
  return (
    <>
      {line1 && <span className="block">{line1}</span>}
      <span className="block">
        {line2}
        {line2 && hl ? ' ' : null}
        {hl}
      </span>
    </>
  );
};

export const AboutPage: React.FC = () => {
  const { setActiveTab, settings } = useShop();

  const page = useMemo(() => normalizeAboutPage(pickStoredAboutPage(settings) || DEFAULT_ABOUT_PAGE), [settings]);
  const [failedPromiseIconSrc, setFailedPromiseIconSrc] = useState<string | null>(null);

  const storeName = settings?.storeName || 'UniqDrop';

  const heroBadge = page.heroBadge ?? '';
  const heroTitle = page.heroTitle ?? '';
  const heroHighlight = page.heroHighlightText ?? '';
  const heroSubtitle = page.heroSubtitle ?? '';
  const heroBtnText = page.heroBtnText ?? '';

  const trustItems = page.trustItems || [];

  const storyBadge = page.storyBadge ?? '';
  const storyTitle = page.storyTitle ?? '';
  const storyHighlight = page.storyHighlightText ?? '';
  const storyParagraph = page.storyParagraph ?? '';
  const storyStats = (page.storyStats || []).filter((s) => s.value);

  const whyBadge = page.whyChooseBadge ?? '';
  const whyTitle = page.whyChooseTitle ?? '';
  const whyHighlight = page.whyChooseHighlightText ?? '';
  const features = page.features || [];

  const stepsBadge = page.stepsBadge ?? '';
  const stepsTitle = page.stepsTitle ?? '';
  const steps = page.steps || [];

  const promiseBadge = page.promiseBadge ?? '';
  const promiseTitle = page.promiseTitle ?? '';
  const promiseDescription = page.promiseDescription ?? '';
  const promiseItems = page.promiseItems || [];
  const promiseIcon = page.promiseIcon || '';
  const showPromiseIcon = Boolean(promiseIcon) && failedPromiseIconSrc !== promiseIcon;
  const promiseIconAttrs = showPromiseIcon ? buildHdImageAttrs(promiseIcon, [112, 224], '56px') : null;

  const ctaTitle = page.ctaTitle ?? '';
  const ctaSubtitle = page.ctaSubtitle ?? '';
  const ctaBtnText = page.ctaBtnText ?? '';

  const show = (key: Parameters<typeof isAboutSectionVisible>[1]) => isAboutSectionVisible(page, key);
  const goShop = () => setActiveTab('shop');

  const primaryBtn =
    'inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold rounded-full shadow-sm hover:shadow-md shadow-blue-600/20 transition-all duration-200 cursor-pointer group focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-200';

  return (
    <div className="bg-white text-slate-800 overflow-x-hidden">
      {/* ================= HERO ================= */}
      <section aria-labelledby={show('hero') ? 'about-hero-title' : 'about-page-heading'} className="bg-white">
        <div className={`${CONTAINER} pt-6 sm:pt-8 ${show('hero') ? 'pb-12 sm:pb-16 lg:pb-20' : 'pb-6'}`}>
          {!show('hero') && (
            <h1 id="about-page-heading" className="sr-only">
              About {storeName}
            </h1>
          )}
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[14px] text-slate-500 font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="hover:text-blue-600 transition-colors cursor-pointer"
            >
              Home
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span className="text-slate-900 font-semibold" aria-current="page">
              About Us
            </span>
          </nav>

          {show('hero') && (
            <div className="mt-7 sm:mt-9 lg:mt-11 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              <Reveal className="lg:col-span-7">
                {heroBadge && <p className={`${EYEBROW} text-slate-500`}>{heroBadge}</p>}
                <h1
                  id="about-hero-title"
                  className={`${heroBadge ? 'mt-3.5' : ''} text-[28px] leading-[1.12] sm:text-4xl lg:text-[44px] font-extrabold tracking-tight text-slate-900 break-words`}
                >
                  {heroTitle && <span className="block">{heroTitle}</span>}
                  {heroHighlight && <span className="block text-blue-600">{heroHighlight}</span>}
                  {!heroTitle && !heroHighlight && <span className="block">About {storeName}</span>}
                </h1>
                {heroSubtitle && (
                  <p className="mt-5 sm:mt-6 max-w-lg text-[15px] sm:text-base text-slate-600 leading-relaxed whitespace-pre-line">
                    {heroSubtitle}
                  </p>
                )}
                {heroBtnText && (
                  <button type="button" onClick={goShop} className={`${primaryBtn} mt-7 sm:mt-8 px-6 py-3 text-sm`}>
                    <span>{heroBtnText}</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                  </button>
                )}
              </Reveal>

              <Reveal delay={0.08} className="lg:col-span-5">
                <MediaCard
                  src={page.heroImage}
                  alt={`${storeName} featured products`}
                  fit="contain"
                  priority
                  className="max-w-[440px] lg:max-w-[460px] mx-auto lg:ml-auto lg:mr-0"
                />
              </Reveal>
            </div>
          )}
        </div>
      </section>

      {/* ================= TRUST BAR ================= */}
      {show('trustBar') && trustItems.length > 0 && (
        <section aria-label="Shopping benefits" className="bg-slate-50 border-y border-slate-200/70">
          <ul
            className={`${CONTAINER} grid ${TRUST_COLS[Math.min(trustItems.length, 6)]} gap-x-4 gap-y-4 py-5 sm:py-6`}
          >
            {trustItems.map((item) => (
              <li
                key={item.id}
                className="flex flex-col items-center text-center gap-2 sm:flex-row sm:justify-center sm:text-left sm:gap-2.5 min-w-0 lg:justify-center first:lg:justify-start last:lg:justify-end"
              >
                <span className="w-8 h-8 shrink-0 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center">
                  <AboutIcon name={item.icon} className="w-4 h-4 text-blue-600" />
                </span>
                <span className="text-[13px] sm:text-sm font-medium text-slate-700 leading-snug">{item.label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ================= OUR STORY ================= */}
      {show('story') && (
        <section aria-labelledby="about-story-title" className="bg-white py-16 sm:py-20 lg:py-24">
          <div
            className={`${CONTAINER} grid grid-cols-1 ${page.storyImage ? 'lg:grid-cols-12' : ''
              } gap-8 lg:gap-12 items-center`}
          >
            {page.storyImage && (
              <Reveal className="lg:col-span-5">
                <MediaCard
                  src={page.storyImage}
                  alt={`The ${storeName} story`}
                  fit="cover"
                  className="max-w-[440px] lg:max-w-[460px] mx-auto lg:mx-0"
                />
              </Reveal>
            )}

            <Reveal delay={0.06} className={page.storyImage ? 'lg:col-span-7' : 'w-full max-w-3xl mx-auto'}>
              {storyBadge && <p className={`${EYEBROW} text-slate-500`}>{storyBadge}</p>}
              <h2
                id="about-story-title"
                className={`${storyBadge ? 'mt-3.5' : ''} text-[24px] leading-[1.18] sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-slate-900`}
              >
                {renderSplitTitle(storyTitle, storyHighlight)}
              </h2>
              {storyParagraph && (
                <p className="mt-5 text-[15px] sm:text-base text-slate-600 leading-relaxed whitespace-pre-line">
                  {storyParagraph}
                </p>
              )}
              {storyStats.length > 0 && (
                <dl className="mt-8 flex flex-wrap justify-center lg:justify-start gap-x-8 sm:gap-x-12 gap-y-5">
                  {storyStats.map((stat) => (
                    <div key={stat.id} className="flex flex-col-reverse items-center text-center lg:items-start lg:text-left">
                      <dt className="mt-1 text-xs sm:text-[13px] text-slate-500 font-medium">{stat.label}</dt>
                      <dd className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight leading-none">
                        {stat.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </Reveal>
          </div>
        </section>
      )}

      {/* ================= WHY CHOOSE ================= */}
      {show('whyChoose') && features.length > 0 && (
        <section aria-labelledby="about-why-title" className="bg-slate-50 py-16 sm:py-20 lg:py-24">
          <div className={CONTAINER}>
            <Reveal className="text-center">
              {whyBadge && <p className={`${EYEBROW} text-slate-500`}>{whyBadge}</p>}
              <h2
                id="about-why-title"
                className={`${whyBadge ? 'mt-3' : ''} text-[24px] sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-slate-900`}
              >
                {whyTitle}{whyHighlight ? <> <span className="text-blue-600">{whyHighlight}</span></> : null}
              </h2>
            </Reveal>

            <div className={`mt-10 sm:mt-12 grid ${FEATURE_COLS[Math.min(features.length, 8)]} gap-4 sm:gap-5`}>
              {features.map((feat, idx) => (
                <Reveal key={feat.id} delay={Math.min(idx, 4) * 0.05}>
                  <article className="h-full bg-white rounded-2xl border border-slate-200/70 p-5 sm:p-6 flex flex-col items-center text-center sm:items-start sm:text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-200/60 hover:border-blue-200">
                    <span className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
                      <AboutIcon name={feat.icon} className="w-5 h-5 text-blue-600" />
                    </span>
                    <h3 className="mt-4 text-[15px] font-bold text-slate-900">{feat.title}</h3>
                    {feat.subtitle && (
                      <p className="mt-1.5 text-[13px] sm:text-sm text-slate-500 leading-relaxed">{feat.subtitle}</p>
                    )}
                  </article>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ================= HOW IT WORKS ================= */}
      {show('steps') && steps.length > 0 && (
        <section aria-labelledby="about-steps-title" className="bg-white py-16 sm:py-20 lg:py-24">
          <div className={CONTAINER}>
            <Reveal className="text-center">
              {stepsBadge && <p className={`${EYEBROW} text-slate-500`}>{stepsBadge}</p>}
              <h2
                id="about-steps-title"
                className={`${stepsBadge ? 'mt-3' : ''} text-[24px] sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-slate-900`}
              >
                {stepsTitle}
              </h2>
            </Reveal>

            <ol className={`mt-12 sm:mt-14 grid ${STEP_COLS[Math.min(steps.length, 6)]} gap-y-10 sm:gap-x-0`}>
              {steps.map((step, idx) => {
                const isLast = idx === steps.length - 1;
                const connectorVisibility = steps.length <= 3 ? 'hidden sm:block' : 'hidden lg:block';
                return (
                  <li key={step.id} className="relative px-4 text-center">
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className={`${connectorVisibility} absolute top-6 left-[calc(50%+2.25rem)] right-[calc(-50%+2.25rem)] border-t border-dashed border-slate-300`}
                      />
                    )}
                    <Reveal delay={idx * 0.08}>
                      <span className="mx-auto w-12 h-12 rounded-full border-[1.5px] border-blue-600/80 bg-white text-blue-600 text-sm font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <h3 className="mt-4 text-base font-bold text-slate-900">{step.title}</h3>
                      {step.subtitle && <p className="mt-1 text-sm text-slate-500">{step.subtitle}</p>}
                    </Reveal>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      )}

      {/* ================= OUR PROMISE ================= */}
      {show('promise') && (
        <section aria-labelledby="about-promise-title" className="bg-[#0b1220] text-white py-16 sm:py-20 lg:py-24">
          <div
            className={`${CONTAINER} grid grid-cols-1 ${promiseItems.length > 0 ? 'lg:grid-cols-2' : ''
              } gap-10 lg:gap-16 items-center`}
          >
            <Reveal>
              {showPromiseIcon && promiseIconAttrs && (
                <img
                  {...promiseIconAttrs}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  onError={() => setFailedPromiseIconSrc(promiseIcon)}
                  className="mb-5 w-14 h-14 object-contain select-none"
                />
              )}
              {promiseBadge && <p className={`${EYEBROW} text-slate-400`}>{promiseBadge}</p>}
              <h2
                id="about-promise-title"
                className={`${promiseBadge ? 'mt-3.5' : ''} max-w-lg text-[24px] leading-[1.18] sm:text-3xl lg:text-[34px] font-bold tracking-tight text-white whitespace-pre-line`}
              >
                {promiseTitle}
              </h2>
              {promiseDescription && (
                <p className="mt-5 max-w-lg text-[15px] sm:text-base text-slate-400 leading-relaxed whitespace-pre-line">
                  {promiseDescription}
                </p>
              )}
            </Reveal>

            {promiseItems.length > 0 && (
              <ul className="space-y-3">
                {promiseItems.map((item, idx) => (
                  <li key={`${idx}-${item}`}>
                    <Reveal delay={idx * 0.06}>
                      <div className="flex items-center gap-3.5 rounded-xl border border-white/10 bg-white/[0.03] px-5 py-4 transition-colors hover:border-white/20 hover:bg-white/[0.05]">
                        <span className="w-6 h-6 shrink-0 rounded-full bg-blue-600/15 flex items-center justify-center">
                          <Check className="w-3.5 h-3.5 text-blue-400" strokeWidth={2.5} aria-hidden="true" />
                        </span>
                        <span className="text-sm font-medium text-slate-100">{item}</span>
                      </div>
                    </Reveal>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* ================= CALL TO ACTION ================= */}
      {show('cta') && (
        <section aria-labelledby="about-cta-title" className="bg-white py-16 sm:py-20 lg:py-24">
          <Reveal className={`${CONTAINER} text-center`}>
            <h2
              id="about-cta-title"
              className="text-[24px] sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-slate-900"
            >
              {ctaTitle}
            </h2>
            {ctaSubtitle && (
              <p className="mt-3 text-[15px] sm:text-base text-slate-500 max-w-xl mx-auto">{ctaSubtitle}</p>
            )}
            {ctaBtnText && (
              <button type="button" onClick={goShop} className={`${primaryBtn} mt-7 px-7 py-3 text-sm`}>
                <span>{ctaBtnText}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
              </button>
            )}
          </Reveal>
        </section>
      )}
    </div>
  );
};

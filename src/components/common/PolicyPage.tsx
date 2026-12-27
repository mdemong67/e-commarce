import React from 'react';
import { useShop } from '../../context/ShopContext';
import { sanitizeLegalPoliciesForRead } from '../../utils/legalPoliciesValidation';

export type PolicyType =
  | 'replacement-policy'
  | 'shipping-delivery'
  | 'privacy-policy'
  | 'terms-conditions'
  | 'refund-policy';

export const PolicyPage: React.FC = () => {
  const { activeTab, setActiveTab, settings } = useShop();

  // Determine current active policy tab
  const currentTab: PolicyType =
    activeTab === 'replacement-policy' ||
    activeTab === 'shipping-delivery' ||
    activeTab === 'privacy-policy' ||
    activeTab === 'terms-conditions' ||
    activeTab === 'refund-policy'
      ? (activeTab as PolicyType)
      : 'replacement-policy';

  const safePolicies = React.useMemo(
    () => sanitizeLegalPoliciesForRead(settings?.legalPolicies),
    [settings?.legalPolicies]
  );

  // Map policy tab to sanitized legalPolicies key and title
  const getPolicyContent = (tab: PolicyType): { text: string; title: string } => {
    switch (tab) {
      case 'replacement-policy':
        return { text: safePolicies.replacementPolicy, title: 'Replacement Policy' };
      case 'shipping-delivery':
        return { text: safePolicies.shippingPolicy, title: 'Shipping & Delivery' };
      case 'privacy-policy':
        return { text: safePolicies.privacyPolicy, title: 'Privacy Policy' };
      case 'terms-conditions':
        return { text: safePolicies.termsAndConditions, title: 'Terms & Conditions' };
      case 'refund-policy':
        return { text: safePolicies.refundPolicy, title: 'Refund Policy' };
      default:
        return { text: safePolicies.replacementPolicy, title: 'Replacement Policy' };
    }
  };

  const currentPolicy = getPolicyContent(currentTab);

  // Helper to parse plain text policy into clean formatted minimal sections
  const renderFormattedContent = (content: string) => {
    const safeText = typeof content === 'string' ? content : '';
    const rawParagraphs = safeText.split(/\n\s*\n/);

    return (
      <div className="space-y-5 text-slate-700">
        {rawParagraphs.map((para, idx) => {
          const trimmed = para.trim();
          if (!trimmed) return null;

          const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
          const firstLine = lines[0] || '';
          const isNumberedHeading = /^[0-9]+[\.\)]\s+/.test(firstLine);

          if (isNumberedHeading) {
            const heading = firstLine;
            const bodyLines = lines.slice(1);

            return (
              <div key={idx} className="pt-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 mb-2.5">
                  {heading}
                </h2>
                {bodyLines.length > 0 && (
                  <div className="space-y-2">
                    {bodyLines.map((line, lineIdx) => {
                      const isBullet = line.startsWith('•') || line.startsWith('-') || line.startsWith('*');
                      const cleanText = line.replace(/^[•\-\*]\s*/, '');
                      return isBullet ? (
                        <div key={lineIdx} className="flex items-start gap-2.5 text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0 mt-2"></span>
                          <span>{cleanText}</span>
                        </div>
                      ) : (
                        <p key={lineIdx} className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                          {line}
                        </p>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          const hasBullets = lines.some((l) => l.startsWith('•') || l.startsWith('-') || l.startsWith('*'));
          if (hasBullets) {
            return (
              <div key={idx} className="space-y-2">
                {lines.map((line, lIdx) => {
                  const isBullet = line.startsWith('•') || line.startsWith('-') || line.startsWith('*');
                  const cleanText = line.replace(/^[•\-\*]\s*/, '');
                  return isBullet ? (
                    <div key={lIdx} className="flex items-start gap-2.5 text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0 mt-2"></span>
                      <span>{cleanText}</span>
                    </div>
                  ) : (
                    <p key={lIdx} className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                      {line}
                    </p>
                  );
                })}
              </div>
            );
          }

          return (
            <p key={idx} className="text-sm sm:text-[15px] text-slate-600 leading-relaxed font-normal">
              {trimmed}
            </p>
          );
        })}
      </div>
    );
  };

  return (
    <div className="max-w-[1320px] mx-auto py-6 sm:py-8 px-3 sm:px-4 min-h-[60vh]">
      {/* Breadcrumbs matching all other pages */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[14px] text-slate-500 mb-5 sm:mb-6 font-medium">
        <button
          type="button"
          onClick={() => {
            setActiveTab('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="hover:text-blue-600 transition-colors cursor-pointer"
        >
          Home
        </button>
        <span className="text-slate-400">/</span>
        <span className="font-bold text-slate-900">{currentPolicy.title}</span>
      </nav>

      {/* Main Content Card - Minimal, Clean & Text-Focused with Brand Border */}
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-blue-200/80 p-5 sm:p-8 lg:p-10 shadow-xs">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-6 pb-4 border-b border-blue-100/80 tracking-tight">
          {currentPolicy.title}
        </h1>

        {renderFormattedContent(currentPolicy.text)}
      </div>
    </div>
  );
};

import React from 'react';
import { Truck, Gift, ShieldCheck, CreditCard } from 'lucide-react';

export const TrustFeatures: React.FC = () => {
  const features = [
    {
      tag: 'Fastest',
      tagColor: 'text-blue-600',
      title: 'Home Delivery',
      icon: <Truck className="w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 text-blue-600 stroke-[1.6]" />,
    },
    {
      tag: 'Easy',
      tagColor: 'text-rose-500',
      title: 'Exchange Facility',
      icon: <Gift className="w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 text-rose-500 stroke-[1.6]" />,
    },
    {
      tag: '100%',
      tagColor: 'text-emerald-600',
      title: 'Authentic Products',
      icon: <ShieldCheck className="w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 text-emerald-600 stroke-[1.6]" />,
    },
    {
      tag: 'Available',
      tagColor: 'text-blue-600',
      title: 'Cash on Delivery',
      icon: <CreditCard className="w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 text-blue-600 stroke-[1.6]" />,
    },
  ];

  return (
    <section className="max-w-[1320px] mx-auto my-4 sm:my-7 px-3 sm:px-4">
      <div className="bg-white rounded-xl sm:rounded-2xl border border-blue-200/80 shadow-[0_4px_14px_-3px_rgba(37,99,235,0.12)] px-2 sm:px-4 md:px-2 py-4 sm:py-5 md:py-5.5 relative">
        {/* Mobile Single Continuous Center Vertical Divider */}
        <div className="md:hidden absolute top-3.5 bottom-3.5 left-1/2 -translate-x-1/2 w-px bg-slate-200/70 pointer-events-none" />

        <div className="grid grid-cols-2 md:grid-cols-4 gap-y-4 sm:gap-y-4.5 md:gap-y-0 md:divide-x md:divide-slate-200/70">
          {features.map((f, i) => (
            <div
              key={i}
              className={`flex items-center justify-start md:justify-center w-full py-0.5 ${
                i % 2 === 0
                  ? 'pl-1.5 sm:pl-3 pr-1 md:px-2 lg:px-4'
                  : 'pl-6 sm:pl-8 pr-1 md:px-2 lg:px-4'
              }`}
            >
              <div className="flex items-center gap-2.5 sm:gap-3 md:gap-3 lg:gap-3.5 shrink-0">
                <div className="w-8 h-8 sm:w-9 sm:h-9 md:w-9 md:h-9 lg:w-10 lg:h-10 flex items-center justify-center shrink-0">
                  {f.icon}
                </div>
                <div className="flex flex-col">
                  <span className={`text-[10.5px] sm:text-xs md:text-xs lg:text-[12.5px] font-medium leading-tight ${f.tagColor}`}>
                    {f.tag}
                  </span>
                  <h3 className="text-xs sm:text-sm md:text-[13px] lg:text-[14.5px] font-semibold text-slate-700 leading-snug tracking-tight mt-0.5 whitespace-nowrap">
                    {f.title}
                  </h3>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};


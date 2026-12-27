import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useShop } from '../../context/ShopContext';
import { Check, X, AlertTriangle, Info } from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useShop();

  return (
    <div className="fixed top-5 sm:top-6 left-1/2 -translate-x-1/2 z-[9999] pointer-events-none flex flex-col items-center gap-2.5 max-w-[92vw] sm:max-w-md w-max">
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: -22, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.94, transition: { duration: 0.16, ease: 'easeOut' } }}
            transition={{ type: 'spring', damping: 26, stiffness: 440 }}
            onClick={() => removeToast && removeToast(toast.id)}
            className="pointer-events-auto cursor-pointer flex items-center gap-2.5 px-4 py-2.5 sm:px-4.5 sm:py-2.5 bg-[#0f172a] text-white border border-white/10 shadow-2xl shadow-black/50 rounded-2xl select-none hover:bg-slate-800 transition-colors duration-150 active:scale-[0.98]"
            title="Click to dismiss"
          >
            {/* Left Circular Icon Badge matching reference image */}
            {toast.type === 'success' && (
              <span className="w-5 h-5 rounded-full bg-[#10b981] flex items-center justify-center shrink-0 shadow-xs">
                <Check className="w-3.5 h-3.5 text-slate-950 stroke-[3]" />
              </span>
            )}
            {toast.type === 'error' && (
              <span className="w-5 h-5 rounded-full bg-rose-500 flex items-center justify-center shrink-0 shadow-xs">
                <X className="w-3.5 h-3.5 text-white stroke-[3]" />
              </span>
            )}
            {toast.type === 'warning' && (
              <span className="w-5 h-5 rounded-full bg-amber-400 flex items-center justify-center shrink-0 shadow-xs">
                <AlertTriangle className="w-3.5 h-3.5 text-slate-950 stroke-[3]" />
              </span>
            )}
            {toast.type === 'info' && (
              <span className="w-5 h-5 rounded-full bg-blue-500 flex items-center justify-center shrink-0 shadow-xs">
                <Info className="w-3.5 h-3.5 text-white stroke-[3]" />
              </span>
            )}

            {/* Notification Text */}
            <span className="text-white font-medium text-[13.5px] sm:text-[14px] tracking-tight leading-none whitespace-nowrap">
              {toast.text}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

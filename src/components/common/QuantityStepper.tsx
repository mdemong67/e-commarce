import React from 'react';
import { Minus, Plus } from 'lucide-react';

interface QuantityStepperProps {
  quantity: number;
  itemName?: string;
  onDecrease: () => void;
  onIncrease: () => void;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Compact, accessible quantity stepper shared across Cart Drawer, Cart Page, and Checkout Order Summary.
 */
export const QuantityStepper: React.FC<QuantityStepperProps> = ({
  quantity,
  itemName = 'item',
  onDecrease,
  onIncrease,
  size = 'sm',
  className = '',
}) => {
  const isMd = size === 'md';

  return (
    <div
      className={`inline-flex items-center border border-slate-200/90 rounded-lg bg-white overflow-hidden shrink-0 ${
        isMd ? 'h-8' : 'h-7'
      } ${className}`.trim()}
    >
      <button
        type="button"
        onClick={onDecrease}
        aria-label={`Decrease quantity of ${itemName}`}
        title="Decrease quantity"
        className={`${
          isMd ? 'w-8' : 'w-7'
        } h-full flex items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer`}
      >
        <Minus className={`${isMd ? 'w-3.5 h-3.5' : 'w-3 h-3'} stroke-[2.2]`} />
      </button>
      <span
        className={`${
          isMd ? 'px-2.5 min-w-[30px] text-[14px]' : 'px-2 min-w-[26px] text-xs sm:text-[13px]'
        } text-center font-semibold text-slate-900 select-none tabular-nums leading-none`}
      >
        {quantity}
      </span>
      <button
        type="button"
        onClick={onIncrease}
        aria-label={`Increase quantity of ${itemName}`}
        title="Increase quantity"
        className={`${
          isMd ? 'w-8' : 'w-7'
        } h-full flex items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer`}
      >
        <Plus className={`${isMd ? 'w-3.5 h-3.5' : 'w-3 h-3'} stroke-[2.2]`} />
      </button>
    </div>
  );
};

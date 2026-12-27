import React from 'react';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'purple';

interface AdminBadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  dot?: boolean;
  className?: string;
  title?: string;
}

export const AdminBadge: React.FC<AdminBadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'md',
  dot = false,
  className = '',
  title,
}) => {
  const variantStyles: Record<BadgeVariant, { bg: string; text: string; dotColor: string }> = {
    success: {
      bg: 'bg-emerald-50 border-emerald-200/80 text-emerald-700',
      text: 'text-emerald-700',
      dotColor: 'bg-emerald-500',
    },
    warning: {
      bg: 'bg-amber-50 border-amber-200/80 text-amber-700',
      text: 'text-amber-700',
      dotColor: 'bg-amber-500',
    },
    danger: {
      bg: 'bg-rose-50 border-rose-200/80 text-rose-700',
      text: 'text-rose-700',
      dotColor: 'bg-rose-500',
    },
    info: {
      bg: 'bg-blue-50 border-blue-200/80 text-blue-700',
      text: 'text-blue-700',
      dotColor: 'bg-blue-500',
    },
    purple: {
      bg: 'bg-purple-50 border-purple-200/80 text-purple-700',
      text: 'text-purple-700',
      dotColor: 'bg-purple-500',
    },
    neutral: {
      bg: 'bg-slate-100 border-slate-200 text-slate-700',
      text: 'text-slate-700',
      dotColor: 'bg-slate-400',
    },
  };

  const current = variantStyles[variant] || variantStyles.neutral;
  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 font-bold rounded-lg border ${current.bg} ${sizeClasses} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${current.dotColor} shrink-0`} />}
      {children}
    </span>
  );
};

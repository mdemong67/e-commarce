import React from 'react';
import {
  ShieldCheck,
  Gem,
  Truck,
  Headphones,
  Banknote,
  Wallet,
  CreditCard,
  Gift,
  Star,
  Heart,
  Clock,
  RefreshCw,
  Lock,
  Package,
  Sparkles,
  ThumbsUp,
  LucideIcon,
} from 'lucide-react';
import { AboutIconKey, normalizeAboutIcon } from '../../utils/aboutPageValidation';

export const ABOUT_ICON_OPTIONS: { key: AboutIconKey; label: string; Icon: LucideIcon }[] = [
  { key: 'shield', label: 'Shield (Quality / Secure)', Icon: ShieldCheck },
  { key: 'diamond', label: 'Diamond (Unique)', Icon: Gem },
  { key: 'truck', label: 'Truck (Delivery)', Icon: Truck },
  { key: 'support', label: 'Headset (Support)', Icon: Headphones },
  { key: 'cash', label: 'Cash (COD)', Icon: Banknote },
  { key: 'wallet', label: 'Wallet (Mobile Banking)', Icon: Wallet },
  { key: 'card', label: 'Card (Payments)', Icon: CreditCard },
  { key: 'gift', label: 'Gift', Icon: Gift },
  { key: 'star', label: 'Star (Rating)', Icon: Star },
  { key: 'heart', label: 'Heart (Care)', Icon: Heart },
  { key: 'clock', label: 'Clock (Fast)', Icon: Clock },
  { key: 'refresh', label: 'Refresh (Easy Return)', Icon: RefreshCw },
  { key: 'lock', label: 'Lock (Privacy)', Icon: Lock },
  { key: 'package', label: 'Package', Icon: Package },
  { key: 'sparkles', label: 'Sparkles (New)', Icon: Sparkles },
  { key: 'thumbsup', label: 'Thumbs Up', Icon: ThumbsUp },
];

const ICON_MAP = ABOUT_ICON_OPTIONS.reduce<Record<string, LucideIcon>>((acc, opt) => {
  acc[opt.key] = opt.Icon;
  return acc;
}, {});

export const AboutIcon: React.FC<{ name?: string; className?: string; strokeWidth?: number }> = ({
  name,
  className,
  strokeWidth = 1.75,
}) => {
  const Icon = ICON_MAP[normalizeAboutIcon(name)] || ShieldCheck;
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
};

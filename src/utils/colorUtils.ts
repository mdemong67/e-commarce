/**
 * Helper utility to convert human-readable color names into visual CSS color styles
 */
export function getColorStyle(colorName: string): { circleBg: string; borderColor?: string } {
  if (!colorName) return { circleBg: '#94a3b8' };

  const name = colorName.trim().toLowerCase();

  // If colorName is a hex code or rgb/hsl string directly
  if (name.startsWith('#') || name.startsWith('rgb') || name.startsWith('hsl')) {
    return { circleBg: colorName };
  }

  const colorMap: Record<string, { circleBg: string; borderColor?: string }> = {
    black: { circleBg: '#0f172a' },
    white: { circleBg: '#ffffff', borderColor: '#cbd5e1' },
    silver: { circleBg: '#94a3b8' },
    gray: { circleBg: '#64748b' },
    grey: { circleBg: '#64748b' },
    red: { circleBg: '#ef4444' },
    crimson: { circleBg: '#dc2626' },
    blue: { circleBg: '#3b82f6' },
    navy: { circleBg: '#1e3a8a' },
    'navy blue': { circleBg: '#1e3a8a' },
    green: { circleBg: '#22c55e' },
    darkgreen: { circleBg: '#15803d' },
    'olive green': { circleBg: '#4d7c0f' },
    yellow: { circleBg: '#eab308' },
    gold: { circleBg: '#d97706' },
    orange: { circleBg: '#f97316' },
    pink: { circleBg: '#ec4899' },
    'rose gold': { circleBg: '#fb7185' },
    rose: { circleBg: '#f43f5e' },
    purple: { circleBg: '#a855f7' },
    violet: { circleBg: '#7c3aed' },
    cyan: { circleBg: '#06b6d4' },
    sky: { circleBg: '#0ea5e9' },
    'sky blue': { circleBg: '#0ea5e9' },
    teal: { circleBg: '#14b8a6' },
    brown: { circleBg: '#78350f' },
    maroon: { circleBg: '#881337' },
    beige: { circleBg: '#f5f5dc', borderColor: '#cbd5e1' },
    cream: { circleBg: '#fffdd0', borderColor: '#cbd5e1' },
    champagne: { circleBg: '#f7e7ce', borderColor: '#cbd5e1' },
    lavender: { circleBg: '#e9d5ff' },
    magenta: { circleBg: '#d946ef' },
    indigo: { circleBg: '#6366f1' },
    peach: { circleBg: '#ffdab9' },
    mint: { circleBg: '#a7f3d0' },
  };

  // Exact match
  if (colorMap[name]) {
    return colorMap[name];
  }

  // Partial substring match
  for (const key of Object.keys(colorMap)) {
    if (name.includes(key)) {
      return colorMap[key];
    }
  }

  // Fallback to named CSS color
  return { circleBg: name };
}

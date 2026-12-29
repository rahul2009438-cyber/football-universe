'use client';

import React from 'react';
import { useThemeArt } from '@/components/ThemeArtProvider';

export function CurrencyValue({
  eurMillions,
  includeBaseWhenConverted = false,
  className = '',
}: {
  eurMillions: number | null | undefined;
  includeBaseWhenConverted?: boolean;
  className?: string;
}) {
  const { formatPrice, formatExact, currency } = useThemeArt();
  return (
    <span className={className} title={currency !== 'EUR' ? `${formatExact(eurMillions)} · Base €${eurMillions ?? 0}M` : undefined}>
      {formatPrice(eurMillions, { includeBaseWhenConverted })}
    </span>
  );
}
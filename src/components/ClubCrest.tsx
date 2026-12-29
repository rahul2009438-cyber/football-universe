'use client';

import React, { useEffect, useState } from 'react';
import type { Club } from '@/types/football';

interface ClubCrestProps {
  club?: Pick<
    Club,
    'name' | 'short_name' | 'primary_color' | 'secondary_color' | 'accent_color' | 'logo_url' | 'is_official_crest' | 'logo_license'
  > & { id?: string } | null;
  fallbackName?: string;
  colors?: { primary: string; secondary: string; accent: string };
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

export function ClubCrest({ club, fallbackName, colors, size = 'md' }: ClubCrestProps) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [club?.id, club?.logo_url]);

  const dims =
    size === 'xs'
      ? 'h-6 w-6 text-[9px] rounded-lg'
      : size === 'sm'
        ? 'h-8 w-8 text-[10px] rounded-xl'
        : size === 'lg'
          ? 'h-14 w-14 text-sm rounded-2xl p-1.5'
          : size === 'xl'
            ? 'h-20 w-20 text-base rounded-2xl p-2'
            : 'h-10 w-10 text-xs rounded-xl';

  const primary = club?.primary_color ?? colors?.primary ?? '#111827';
  const secondary = club?.secondary_color ?? colors?.secondary ?? '#D4AF37';
  const accent = club?.accent_color ?? colors?.accent ?? '#38BDF8';
  const shortLabel =
    club?.short_name ??
    (fallbackName ?? 'FC')
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 3)
      .toUpperCase();

  if (club?.logo_url && club.is_official_crest && !imgErr) {
    return (
      <div
        className={`relative flex ${dims} shrink-0 items-center justify-center border border-slate-900/10 bg-white/95 p-1 shadow-sm dark:border-white/15`}
        title={`${club.name} — ${club.logo_license ?? 'Verified Club Crest'}`}
      >
        <img
          src={club.logo_url}
          alt={`${club.name} crest`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className="h-full w-full object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.2)]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex ${dims} shrink-0 items-center justify-center border font-black shadow-sm`}
      style={{
        background: `linear-gradient(145deg, ${primary}, ${secondary})`,
        borderColor: accent,
        color: primary.toUpperCase() === '#FFFFFF' ? '#0f172a' : '#ffffff',
      }}
      title={`${club?.name ?? fallbackName ?? 'Club'} — Custom Alternative Club Identity`}
    >
      <span className="drop-shadow-sm">{shortLabel}</span>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Palette, Shield, Sparkles } from 'lucide-react';
import { CARD_CATEGORY_STYLES, POSITION_COLORS, isoToFlag } from '@/lib/constants';
import { useThemeArt } from '@/components/ThemeArtProvider';
import type { ArtStyle, Player } from '@/types/football';

interface PlayerCardProps {
  player: Player;
  compact?: boolean;
  featured?: boolean;
  pricePaid?: number;
  artStyleOverride?: ArtStyle;
  onSelect?: (player: Player) => void;
  actionSlot?: React.ReactNode;
}

export function PlayerCard({
  player,
  compact = false,
  featured = false,
  pricePaid,
  artStyleOverride,
  onSelect,
  actionSlot,
}: PlayerCardProps) {
  const [imgError, setImgError] = useState(false);
  const { artStyle: globalArtStyle, formatPrice, currency } = useThemeArt();
  const mode = artStyleOverride ?? globalArtStyle;

  useEffect(() => {
    setImgError(false);
  }, [player.id, player.portrait_url]);

  const style = CARD_CATEGORY_STYLES[player.card_category] ?? CARD_CATEGORY_STYLES.Common;
  const posStyle = POSITION_COLORS[player.position] ?? POSITION_COLORS.MID;
  const initials = player.common_name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderArtwork = (heightClass: string) => {
    if (!player.portrait_url || imgError) {
      return (
        <div
          className={`relative flex ${heightClass} w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-zinc-900 via-zinc-950 to-black text-zinc-300`}
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(212,175,55,0.22),transparent_65%)]" />
          <Shield className="mb-1.5 h-10 w-10 text-amber-400/75" />
          <span className="text-2xl font-black tracking-widest text-white">{initials}</span>
          <span className="mt-1 text-[10px] uppercase tracking-wider text-zinc-400">{player.nationality}</span>
        </div>
      );
    }

    if (mode === 'anime') {
      return (
        <div className={`relative ${heightClass} w-full overflow-hidden bg-zinc-950`}>
          {/* Anime Speedlines & Halftone Atmospheric Layer */}
          <div
            className="pointer-events-none absolute inset-0 z-10 opacity-35 mix-blend-screen"
            style={{
              backgroundImage:
                'radial-gradient(circle at 50% 25%, rgba(251,191,36,0.35), transparent 60%), repeating-linear-gradient(125deg, rgba(56,189,248,0.12) 0px, rgba(56,189,248,0.12) 2px, transparent 2px, transparent 14px)',
            }}
          />
          <img
            src={player.portrait_url}
            alt={`${player.common_name} anime football illustration`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            style={{
              filter: 'url(#fu-anime-cel) contrast(1.16) saturate(1.22) brightness(1.04)',
            }}
            className="h-full w-full object-cover object-[50%_15%] transition-transform duration-500 group-hover:scale-105"
          />
          <span className="absolute left-2 top-2 z-20 inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-black/70 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200 backdrop-blur-sm">
            <Palette className="h-2.5 w-2.5" />
            Anime Art
          </span>
        </div>
      );
    }

    return (
      <div className={`relative ${heightClass} w-full overflow-hidden bg-zinc-950`}>
        <img
          src={player.portrait_url}
          alt={player.common_name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover object-[50%_15%] transition-transform duration-500 group-hover:scale-105"
        />
      </div>
    );
  };

  if (compact) {
    return (
      <div
        onClick={() => onSelect?.(player)}
        className={`group relative overflow-hidden rounded-xl border ${style.border} bg-gradient-to-br ${style.bg} p-2.5 ${style.glow} transition-all duration-200 hover:-translate-y-0.5 ${onSelect ? 'cursor-pointer' : ''}`}
      >
        <div className={`pointer-events-none absolute inset-0 bg-gradient-to-tr ${style.shimmer}`} />
        <div className="relative flex items-center gap-2.5">
          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-zinc-950/80">
            {player.portrait_url && !imgError ? (
              <img
                src={player.portrait_url}
                alt={player.common_name}
                loading="lazy"
                onError={() => setImgError(true)}
                style={mode === 'anime' ? { filter: 'url(#fu-anime-cel) contrast(1.12) saturate(1.2)' } : undefined}
                className="h-full w-full object-cover object-[50%_15%]"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xs font-bold text-zinc-300">
                {initials}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${posStyle}`}>
                {player.position}
              </span>
              <span className="text-xs">{isoToFlag(player.nationality_code)}</span>
              <span className={`truncate text-[10px] font-semibold uppercase tracking-wider ${style.textAccent}`}>
                {player.card_category}
              </span>
            </div>
            <p className="mt-0.5 truncate text-sm font-bold text-white">{player.common_name}</p>
            <p className="truncate text-[11px] text-zinc-300">
              {player.club_name} · {formatPrice(pricePaid !== undefined ? pricePaid : player.base_auction_value)}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`group relative flex flex-col overflow-hidden rounded-2xl border-2 ${style.border} bg-gradient-to-b ${style.bg} ${style.glow} transition-all duration-300 hover:-translate-y-1`}
    >
      <div className={`pointer-events-none absolute inset-0 bg-gradient-to-tr ${style.shimmer}`} />

      {/* Top metadata bar — STRICTLY NO OVR RATING */}
      <div className="relative flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className={`rounded-md border px-2 py-0.5 text-xs font-extrabold tracking-wide ${posStyle}`}>
            {player.position}
          </span>
          <span className="text-base leading-none" title={player.nationality}>
            {isoToFlag(player.nationality_code)}
          </span>
          <span className="max-w-[90px] truncate text-[11px] font-medium text-zinc-200">{player.nationality}</span>
        </div>
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${style.badge}`}>
          {player.is_retired ? <Award className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
          {style.rarityLabel}
        </span>
      </div>

      {/* Consistent Portrait Frame — object-[50%_15%] prevents head/face cropping */}
      <div className="relative mx-3.5 mt-3 overflow-hidden rounded-xl border border-white/15 bg-zinc-950">
        {renderArtwork(featured ? 'h-64 sm:h-72' : 'h-52')}
        <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/60 to-transparent p-3 pt-10">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-300">
            {player.is_retired ? 'Retired Legend' : player.age ? `Age ${player.age}` : 'Active Pro'} ·{' '}
            {player.preferred_foot ?? 'Right'} Foot
          </p>
          <h3 className="truncate text-lg font-extrabold tracking-tight text-white">{player.common_name}</h3>
        </div>
      </div>

      {/* Club, Role, Traits & Actions */}
      <div className="relative flex flex-1 flex-col justify-between gap-3 p-3.5">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-200">
            <span className="truncate font-bold">{player.club_name}</span>
            <span className="shrink-0 text-[11px] text-zinc-400">{player.league_name}</span>
          </div>
          <p className="mt-1 truncate text-xs font-medium text-amber-200/95">
            {player.attributes.tactical_role ?? `${player.position} Specialist`}
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-zinc-400">
            <span>{player.card_category} Edition</span>
            {player.secondary_positions.length > 0 && (
              <span className="truncate text-sky-300">Alt: {player.secondary_positions.join('/')}</span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {(player.attributes.playstyle_tags ?? []).slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-white/10 bg-black/40 px-2 py-0.5 text-[10px] font-medium text-zinc-200"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-zinc-400">
              {pricePaid !== undefined ? 'Winning Bid' : 'Market Base'}
            </p>
            <p className="text-sm font-extrabold text-amber-300">
              {formatPrice(pricePaid !== undefined ? pricePaid : player.base_auction_value, {
                includeBaseWhenConverted: currency !== 'EUR',
              })}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {actionSlot}
            <Link
              href={`/players/${player.id}`}
              className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              Profile
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

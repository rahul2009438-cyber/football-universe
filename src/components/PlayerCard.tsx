'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Award, Shield, Sparkles } from 'lucide-react';
import { CARD_CATEGORY_STYLES, POSITION_COLORS, isoToFlag } from '@/lib/constants';
import type { Player } from '@/types/football';

interface PlayerCardProps {
  player: Player;
  compact?: boolean;
  pricePaid?: number;
  onSelect?: (player: Player) => void;
  actionSlot?: React.ReactNode;
}

export function PlayerCard({ player, compact = false, pricePaid, onSelect, actionSlot }: PlayerCardProps) {
  const [imgError, setImgError] = useState(false);
  const style = CARD_CATEGORY_STYLES[player.card_category] ?? CARD_CATEGORY_STYLES.Common;
  const posStyle = POSITION_COLORS[player.position] ?? POSITION_COLORS.MID;
  const initials = player.common_name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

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
                onError={() => setImgError(true)}
                className="h-full w-full object-cover object-top"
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
            <p className="truncate text-[11px] text-zinc-400">
              {player.club_name} {pricePaid !== undefined ? `· €${pricePaid}M` : `· Base €${player.base_auction_value}M`}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`group relative flex flex-col overflow-hidden rounded-2xl border ${style.border} bg-gradient-to-b ${style.bg} ${style.glow} transition-all duration-300 hover:-translate-y-1`}
    >
      <div className={`pointer-events-none absolute inset-0 bg-gradient-to-tr ${style.shimmer}`} />

      {/* Top metadata bar — strictly NO OVR rating */}
      <div className="relative flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className={`rounded-md border px-2 py-0.5 text-xs font-extrabold tracking-wide ${posStyle}`}>
            {player.position}
          </span>
          <span className="text-base leading-none" title={player.nationality}>
            {isoToFlag(player.nationality_code)}
          </span>
          <span className="text-[11px] font-medium text-zinc-300">{player.nationality}</span>
        </div>
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${style.badge}`}>
          {player.is_retired ? <Award className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
          {player.card_category}
        </span>
      </div>

      {/* Portrait frame */}
      <div className="relative mx-3.5 mt-3 h-48 overflow-hidden rounded-xl border border-white/10 bg-zinc-950/70">
        {player.portrait_url && !imgError ? (
          <img
            src={player.portrait_url}
            alt={player.common_name}
            onError={() => setImgError(true)}
            className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-zinc-900 to-zinc-950 text-zinc-400">
            <Shield className="mb-1.5 h-9 w-9 text-amber-400/60" />
            <span className="text-xl font-black tracking-widest text-zinc-200">{initials}</span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-3 pt-8">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-300">
            {player.is_retired ? 'Retired Legend' : player.age ? `Age ${player.age}` : 'Active Pro'} · {player.preferred_foot ?? 'Right'} Foot
          </p>
          <h3 className="truncate text-lg font-extrabold tracking-tight text-white">{player.common_name}</h3>
        </div>
      </div>

      {/* Club, Role, Verified Traits */}
      <div className="relative flex flex-1 flex-col justify-between gap-3 p-3.5">
        <div>
          <div className="flex items-center justify-between text-xs text-zinc-300">
            <span className="truncate font-semibold">{player.club_name}</span>
            <span className="shrink-0 text-[11px] text-zinc-400">{player.league_name}</span>
          </div>
          <p className="mt-1 text-xs font-medium text-amber-200/90">
            {player.attributes.tactical_role ?? `${player.position} Specialist`}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(player.attributes.playstyle_tags ?? []).slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-white/10 bg-black/35 px-2 py-0.5 text-[10px] font-medium text-zinc-300"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-zinc-400">
              {pricePaid !== undefined ? 'Winning Bid' : 'Starting Valuation'}
            </p>
            <p className="text-sm font-extrabold text-amber-300">
              €{pricePaid !== undefined ? pricePaid : player.base_auction_value}M
            </p>
          </div>
          <div className="flex items-center gap-2">
            {actionSlot}
            <Link
              href={`/players/${player.id}`}
              className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-white/15"
            >
              Profile
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
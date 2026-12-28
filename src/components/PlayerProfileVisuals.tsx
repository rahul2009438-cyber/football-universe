'use client';

import React, { useState } from 'react';
import { Bookmark, Check, Palette, Shield, Star } from 'lucide-react';
import { useThemeArt } from '@/components/ThemeArtProvider';
import type { Player } from '@/types/football';

export function PlayerProfilePortrait({ player }: { player: Player }) {
  const { artStyle } = useThemeArt();
  const [imgErr, setImgErr] = useState(false);

  return (
    <div className="relative h-80 overflow-hidden rounded-2xl border border-white/15 bg-zinc-950">
      {player.portrait_url && !imgErr ? (
        <>
          {artStyle === 'anime' && (
            <div
              className="pointer-events-none absolute inset-0 z-10 opacity-35 mix-blend-screen"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 50% 25%, rgba(251,191,36,0.35), transparent 60%), repeating-linear-gradient(125deg, rgba(56,189,248,0.12) 0px, rgba(56,189,248,0.12) 2px, transparent 2px, transparent 14px)',
              }}
            />
          )}
          <img
            src={player.portrait_url}
            alt={artStyle === 'anime' ? `${player.full_name} anime illustration` : player.full_name}
            onError={() => setImgErr(true)}
            style={
              artStyle === 'anime'
                ? { filter: 'url(#fu-anime-cel) contrast(1.14) saturate(1.2) brightness(1.04)' }
                : undefined
            }
            className="h-full w-full object-cover object-[50%_15%]"
          />
          {artStyle === 'anime' && (
            <span className="absolute left-3 top-3 z-20 inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-black/75 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200 backdrop-blur-sm">
              <Palette className="h-3 w-3" />
              Anime Illustration Mode
            </span>
          )}
        </>
      ) : (
        <div className="flex h-full items-center justify-center">
          <Shield className="h-16 w-16 text-amber-400/50" />
        </div>
      )}
    </div>
  );
}

export function PlayerProfileActions({ player }: { player: Player }) {
  const [saved, setSaved] = useState(false);
  const [watchlisted, setWatchlisted] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function toggleCollect() {
    setFeedback(null);
    const res = await fetch('/api/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ player_id: player.id }),
    });
    if (res.status === 401) {
      setFeedback('Sign in first to save players to your collection.');
      return;
    }
    const d = await res.json();
    setSaved(Boolean(d.saved));
    setFeedback(d.saved ? 'Added to your Scouted Collection.' : 'Removed from collection.');
  }

  async function addWatchlist() {
    setFeedback(null);
    const res = await fetch('/api/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        player_id: player.id,
        priority: 'high',
        max_personal_bid: Math.max(15, player.base_auction_value),
        preferred_position: player.position,
        notes: `Target from profile (${player.club_name})`,
      }),
    });
    if (res.status === 401) {
      setFeedback('Sign in first to add private watchlist targets.');
      return;
    }
    if (res.ok) {
      setWatchlisted(true);
      setFeedback(`Added to Private Watchlist (Max €${Math.max(15, player.base_auction_value)}M).`);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={toggleCollect}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            saved
              ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
              : 'border-white/15 bg-white/10 text-white hover:bg-white/20'
          }`}
        >
          {saved ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
          {saved ? 'In Collection' : 'Save to Collection'}
        </button>
        <button
          type="button"
          onClick={addWatchlist}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            watchlisted
              ? 'border-amber-400/60 bg-amber-400/25 text-amber-200'
              : 'border-amber-400/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${watchlisted ? 'fill-amber-300' : ''}`} />
          {watchlisted ? 'On Private Watchlist' : 'Add to Auction Watchlist'}
        </button>
      </div>
      {feedback && <p className="text-[11px] font-medium text-amber-200">{feedback}</p>}
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart3, Bookmark, Check, Download, Palette, Radio, Share2, Shield, Star } from 'lucide-react';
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
  const { formatPrice } = useThemeArt();
  const [saved, setSaved] = useState(false);
  const [watchlisted, setWatchlisted] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [market, setMarket] = useState<{
    internalAuctionStats: { salesCount: number; avgAuctionPrice: number | null; minPrice: number | null; maxPrice: number | null; note: string };
    recentSales: { id: string; price: number; club_name: string; room_code?: string; purchased_at: string }[];
    availability: { room_code: string; room_name: string; status: string }[];
  } | null>(null);

  useEffect(() => {
    fetch(`/api/players/market?player_id=${encodeURIComponent(player.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.internalAuctionStats) setMarket(d);
      })
      .catch(() => {});
  }, [player.id]);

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

  function exportCollectiblePlayerPng() {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 960, 540);
    grad.addColorStop(0, '#070b14');
    grad.addColorStop(1, '#142038');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 540);

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 912, 492);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`FOOTBALL UNIVERSE 5.0 · ${player.card_category.toUpperCase()} COLLECTIBLE CARD`, 54, 72);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px sans-serif';
    ctx.fillText(player.common_name, 54, 146);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`${player.position} · ${player.club_name} · ${player.nationality}`, 54, 192);
    ctx.fillText(
      `Status: ${player.is_retired ? 'Verified Legend' : 'Active Pro'} · Base Auction Ref: €${player.base_auction_value}M · Zero OVR`,
      54,
      234,
    );

    const tags = (player.attributes.playstyle_tags ?? []).join(' · ') || player.attributes.tactical_role || 'Verified Profile';
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`Traits: ${tags}`, 54, 296);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '18px sans-serif';
    ctx.fillText((player.career_info ?? '').slice(0, 90), 54, 344);
    ctx.fillText(`Data Source: ${player.data_source}`, 54, 466);

    const link = document.createElement('a');
    link.download = `${player.id}-collectible-card.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setFeedback('Collectible Player Card PNG exported!');
  }

  return (
    <div className="space-y-4">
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
        <button
          type="button"
          onClick={exportCollectiblePlayerPng}
          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
        >
          <Download className="h-3.5 w-3.5" /> Export Collectible PNG
        </button>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(window.location.href);
            setFeedback('Shareable player profile URL copied!');
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
        >
          <Share2 className="h-3.5 w-3.5" /> Share Profile
        </button>
      </div>
      {feedback && <p className="text-[11px] font-medium text-amber-200">{feedback}</p>}

      {/* Player Market Intelligence & Availability */}
      {market && (
        <div className="grid gap-3 rounded-2xl border border-white/10 bg-black/40 p-3.5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
              <BarChart3 className="h-3.5 w-3.5" /> Football Universe Market Intelligence
            </p>
            <p className="text-xs text-zinc-200">
              Confirmed Auction Sales: <strong>{market.internalAuctionStats.salesCount}</strong>
              {market.internalAuctionStats.avgAuctionPrice !== null && (
                <>
                  {' · '}Avg: <strong>{formatPrice(market.internalAuctionStats.avgAuctionPrice)}</strong> · Range:{' '}
                  {formatPrice(market.internalAuctionStats.minPrice)} – {formatPrice(market.internalAuctionStats.maxPrice)}
                </>
              )}
            </p>
            <p className="text-[10px] text-zinc-400">{market.internalAuctionStats.note}</p>
            {market.recentSales.length > 0 && (
              <div className="space-y-1 pt-1 text-[11px] text-zinc-300">
                {market.recentSales.slice(0, 3).map((s) => (
                  <p key={s.id}>
                    • Signed by <strong>{s.club_name}</strong> for {formatPrice(s.price)} ({s.room_code ? `#${s.room_code}` : 'Auction'})
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              <Radio className="h-3.5 w-3.5" /> Live Availability Intelligence
            </p>
            {market.availability.length === 0 ? (
              <p className="text-xs text-zinc-400">Available in global player pool — launch an auction room to draft.</p>
            ) : (
              <div className="space-y-1 text-xs">
                {market.availability.map((av) => (
                  <Link
                    key={av.room_code}
                    href={`/auction/${av.room_code}`}
                    className="block rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-200 hover:bg-emerald-500/20"
                  >
                    <strong>#{av.room_code}</strong> {av.room_name} — {av.status}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

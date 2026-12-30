'use client';

import React from 'react';
import { AlertTriangle, Bot, BrainCircuit, Clock, Star, Zap } from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { PlayerCard } from '@/components/PlayerCard';
import { QUICK_BID_DELTAS } from '@/lib/constants';
import type {
  AuctionRoom,
  BidRecord,
  Club,
  Player,
  Position,
  RoomParticipant,
  WatchlistItem,
} from '@/types/football';

interface AuctionLiveStageProps {
  room: AuctionRoom;
  currentPlayer: Player;
  bidsCount: number;
  badgeCfg: { label: string; cls: string };
  secondsLeft: number;
  currentWatchTarget: WatchlistItem | null;
  pricePulse: boolean;
  hasLeader: boolean;
  currentHigh: number;
  startBid: number;
  highestBidder: RoomParticipant | null;
  highestBidderClub: Club | undefined;
  myParticipant: RoomParticipant | null;
  myLatestBidOnLot: BidRecord | null;
  minNextBid: number;
  aiCommentary: string | null;
  auctionAdvice: {
    tone: 'good' | 'warn' | 'neutral';
    verdict: string;
    text: string;
    budgetImpact: string;
    alternatives: { id: string; common_name: string; base_auction_value: number }[];
  } | null;
  myMissingPositions: { pos: Position; have: number; need: number }[];
  bidSubmitting: boolean;
  customBidInput: string;
  setCustomBidInput: (v: string) => void;
  autoBidInput: string;
  setAutoBidInput: (v: string) => void;
  currency: string;
  isFxFallback: boolean;
  allHumansTaken: boolean;
  onPlaceBid: (amount: number) => void;
  onCustomBid: (e: React.FormEvent) => void;
  onSaveAutoBid: (e: React.FormEvent) => void;
  onJoinRoom: () => void;
  formatPrice: (eurM: number) => string;
}

export function AuctionLiveStage({
  room,
  currentPlayer,
  bidsCount,
  badgeCfg,
  secondsLeft,
  currentWatchTarget,
  pricePulse,
  hasLeader,
  currentHigh,
  startBid,
  highestBidder,
  highestBidderClub,
  myParticipant,
  myLatestBidOnLot,
  minNextBid,
  aiCommentary,
  auctionAdvice,
  myMissingPositions,
  bidSubmitting,
  customBidInput,
  setCustomBidInput,
  autoBidInput,
  setAutoBidInput,
  currency,
  isFxFallback,
  allHumansTaken,
  onPlaceBid,
  onCustomBid,
  onSaveAutoBid,
  onJoinRoom,
  formatPrice,
}: AuctionLiveStageProps) {
  return (
    <div className="space-y-4 rounded-2xl border-2 border-amber-500/40 bg-white/95 p-5 shadow-2xl dark:bg-[#0d111a]/95">
      {/* Lot Header + Bid Status State Badge + Animated Countdown */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
          <span>
            Lot {room.current_queue_index + 1}/{room.player_queue.length}
          </span>
          <span>· {bidsCount} bid(s)</span>
          {(room.featured_player_ids ?? []).includes(currentPlayer.id) && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-600 dark:text-amber-300">
              <Star className="h-3 w-3" /> FEATURED LOT
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black tracking-wider ${badgeCfg.cls}`}>
            {badgeCfg.label}
          </span>
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-sm font-black ${
              secondsLeft <= 6
                ? 'animate-pulse border-rose-500/60 bg-rose-500/20 text-rose-600 dark:text-rose-200'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-200'
            }`}
          >
            <Clock className="h-4 w-4" />
            {secondsLeft}s
          </div>
        </div>
      </div>

      {/* Large Featured Center Card */}
      <PlayerCard key={currentPlayer.id} player={currentPlayer} featured />

      {/* Private Watchlist Alert (only visible to owner) */}
      {currentWatchTarget && (
        <div className="flex items-center justify-between rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-2 text-xs text-amber-900 dark:text-amber-100">
          <span className="font-bold">
            ★ Watchlist ({currentWatchTarget.priority.toUpperCase()}) — Private Max:{' '}
            {currentWatchTarget.max_personal_bid ? formatPrice(currentWatchTarget.max_personal_bid) : 'Unset'}
          </span>
          {currentWatchTarget.max_personal_bid && minNextBid > currentWatchTarget.max_personal_bid && (
            <span className="inline-flex items-center gap-1 font-extrabold text-rose-500">
              <AlertTriangle className="h-3.5 w-3.5" /> Above Your Max
            </span>
          )}
        </div>
      )}

      {/* Crystal Clear 4-Metric Bid Information Hierarchy */}
      <div
        className={`space-y-3 rounded-xl border border-slate-900/10 bg-slate-900 p-4 text-white dark:border-white/10 dark:bg-black/65 ${
          pricePulse ? 'animate-bid-pulse' : ''
        }`}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-zinc-400">
              {hasLeader ? 'Current Highest Bid' : 'Room Opening Ask'}
            </p>
            <p className="text-2xl font-black text-amber-300 sm:text-3xl">
              {formatPrice(hasLeader ? currentHigh : startBid)}
            </p>
            <p className="text-[10px] text-zinc-400">
              Original Base: {formatPrice(currentPlayer.base_auction_value)} · Lot Open: {formatPrice(startBid)}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {highestBidder && (
              <ClubCrest
                club={highestBidderClub}
                fallbackName={highestBidder.club_name}
                colors={highestBidder.club_colors}
                size="sm"
              />
            )}
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-zinc-400">Latest Highest Bidder</p>
              <p className="truncate text-sm font-extrabold text-white">
                {highestBidder ? highestBidder.club_name : 'No Bids Yet'}
              </p>
              <p className="truncate text-[11px] text-amber-200/90">
                {highestBidder
                  ? highestBidder.is_ai
                    ? `AI · ${highestBidder.ai_personality}`
                    : highestBidder.manager_name
                  : 'Place opening bid below'}
              </p>
            </div>
          </div>
        </div>

        {/* My Latest Bid + Minimum Next Valid Bid */}
        {myParticipant && (
          <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-2.5 text-[11px]">
            <div>
              <span className="block text-[10px] text-zinc-400">Your Latest Bid</span>
              <strong className="font-mono text-white">
                {myLatestBidOnLot ? formatPrice(myLatestBidOnLot.amount) : 'None on lot'}
              </strong>
            </div>
            <div>
              <span className="block text-[10px] text-zinc-400">Min Next Valid Bid</span>
              <strong className="font-mono text-amber-300">{formatPrice(minNextBid)}</strong>
            </div>
            <div>
              <span className="block text-[10px] text-zinc-400">Remaining Budget</span>
              <strong className="font-mono text-emerald-300">{formatPrice(myParticipant.budget_remaining)}</strong>
            </div>
          </div>
        )}
      </div>

      {/* AI Strategic Commentary */}
      {aiCommentary && (
        <div className="flex items-start gap-2 rounded-xl border border-purple-500/30 bg-purple-500/10 p-2.5 text-[11px] text-purple-800 dark:text-purple-200">
          <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{aiCommentary}</span>
        </div>
      )}

      {/* Personal Auction Intelligence + Strategy Reserve */}
      {auctionAdvice && (
        <div
          className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs ${
            auctionAdvice.tone === 'good'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : auctionAdvice.tone === 'warn'
                ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-200'
                : 'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200'
          }`}
        >
          <BrainCircuit className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-black/15 px-1.5 py-0.5 text-[10px] font-black uppercase dark:bg-white/10">
                AI Advisor: {auctionAdvice.verdict}
              </span>
              <span>{auctionAdvice.text}</span>
            </div>
            {auctionAdvice.budgetImpact && (
              <p className="text-[10px] opacity-90">{auctionAdvice.budgetImpact}</p>
            )}
            {auctionAdvice.alternatives.length > 0 && (
              <p className="text-[10px] opacity-85">
                Affordable alternatives: {auctionAdvice.alternatives.map((a) => `${a.common_name} (${formatPrice(a.base_auction_value)})`).join(' · ')}
              </p>
            )}
            {myParticipant && myMissingPositions.length > 0 && (
              <p className="text-[10px] opacity-85">
                Strategy Reserve: keep funds for {myMissingPositions.map((m) => `${m.need - m.have} ${m.pos}`).join(', ')} starters.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Bidding Dock: +1, +5, +10, +25, +50 + Custom Input */}
      {myParticipant ? (
        <div className="space-y-3">
          <div className="grid grid-cols-5 gap-1.5">
            {QUICK_BID_DELTAS.map((delta) => {
              const amt = hasLeader ? currentHigh + delta : startBid + (delta === 1 ? 0 : delta);
              const invalidInc = amt < minNextBid;
              const disabled =
                bidSubmitting ||
                invalidInc ||
                room.highest_bidder_slot_id === myParticipant.id ||
                myParticipant.budget_remaining < amt;
              return (
                <button
                  key={delta}
                  type="button"
                  disabled={disabled}
                  onClick={() => onPlaceBid(amt)}
                  className="rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 px-1 py-2 text-center font-mono text-[11px] font-black text-black shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <span className="block text-[9px] uppercase">+{delta}M €</span>
                  <span className="block truncate">{formatPrice(amt)}</span>
                </button>
              );
            })}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <form onSubmit={onCustomBid} className="flex gap-1.5">
              <input
                type="number"
                min={minNextBid}
                max={myParticipant.budget_remaining}
                value={customBidInput}
                onChange={(e) => setCustomBidInput(e.target.value)}
                placeholder={`Bid ≥ €${minNextBid}M`}
                className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-400 dark:border-white/10 dark:bg-black/50 dark:text-white"
              />
              <button
                type="submit"
                disabled={bidSubmitting || room.highest_bidder_slot_id === myParticipant.id}
                className="shrink-0 rounded-xl bg-emerald-400 px-3 py-2 text-xs font-extrabold text-black disabled:opacity-40"
              >
                {bidSubmitting ? 'Sending…' : 'Place Bid'}
              </button>
            </form>

            <form onSubmit={onSaveAutoBid} className="flex gap-1.5">
              <div className="relative flex-1">
                <Zap className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-sky-400" />
                <input
                  type="number"
                  min={0}
                  max={myParticipant.budget_remaining}
                  value={autoBidInput}
                  onChange={(e) => setAutoBidInput(e.target.value)}
                  placeholder="Auto-Max (€M)"
                  className="w-full rounded-xl border border-slate-900/15 bg-slate-50 py-2 pl-7 pr-2 text-xs text-slate-900 outline-none focus:border-sky-400 dark:border-white/10 dark:bg-black/50 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="shrink-0 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-700 dark:text-sky-200"
              >
                Auto
              </button>
            </form>
          </div>
          <p className="text-[10px] text-slate-500 dark:text-zinc-400">
            Server bids settle in base EUR millions (€M). Display view: {currency} ({isFxFallback ? 'Baseline' : 'Live ECB'}). Switching currency never alters bids.
          </p>
        </div>
      ) : (
        !allHumansTaken && (
          <button
            type="button"
            onClick={onJoinRoom}
            className="w-full rounded-xl bg-sky-400 py-3 text-xs font-extrabold text-black"
          >
            Join Open Slot to Place Bids
          </button>
        )
      )}
    </div>
  );
}

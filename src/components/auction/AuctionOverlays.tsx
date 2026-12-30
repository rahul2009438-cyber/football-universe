'use client';

import React from 'react';
import Link from 'next/link';
import { Bell, Hammer, X } from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { DivisionClubPicker } from '@/components/DivisionClubPicker';
import type {
  AuctionRoom,
  Club,
  League,
  Player,
  RoomParticipant,
  SettledLotSnapshot,
  WatchlistItem,
} from '@/types/football';

export function AuctionOverlaysAndDrawers({
  toastAlert,
  onDismissToast,
  settledOverlay,
  settledClub,
  onDismissSettled,
  showWatchlistDrawer,
  watchlist,
  showClubModal,
  onCloseClubModal,
  myParticipant,
  clubs,
  leagues,
  onSelectClub,
  room,
  currentPlayer,
  hasLeader,
  currentHigh,
  startBid,
  secondsLeft,
  bidSubmitting,
  minNextBid,
  onPlaceBid,
  formatPrice,
}: {
  toastAlert: { tone: 'warn' | 'info' | 'good'; text: string } | null;
  onDismissToast: () => void;
  settledOverlay: { key: string; snap: SettledLotSnapshot } | null;
  settledClub: Club | undefined;
  onDismissSettled: () => void;
  showWatchlistDrawer: boolean;
  watchlist: WatchlistItem[];
  showClubModal: boolean;
  onCloseClubModal: () => void;
  myParticipant: RoomParticipant | null;
  clubs: Club[];
  leagues: League[];
  onSelectClub: (clubId: string) => void;
  room: AuctionRoom;
  currentPlayer: Player | null;
  hasLeader: boolean;
  currentHigh: number;
  startBid: number;
  secondsLeft: number;
  bidSubmitting: boolean;
  minNextBid: number;
  onPlaceBid: (amount: number) => void;
  formatPrice: (eurM: number, opts?: { includeBaseWhenConverted?: boolean }) => string;
}) {
  return (
    <>
      {toastAlert && (
        <div
          className={`fixed right-4 top-20 z-40 flex max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-bold shadow-xl backdrop-blur-md ${
            toastAlert.tone === 'warn'
              ? 'border-rose-500 bg-rose-950/95 text-rose-100'
              : toastAlert.tone === 'good'
                ? 'border-emerald-500 bg-emerald-950/95 text-emerald-100'
                : 'border-amber-400 bg-slate-950/95 text-amber-100'
          }`}
        >
          <Bell className="h-4 w-4 shrink-0" />
          <span className="flex-1">{toastAlert.text}</span>
          <button type="button" onClick={onDismissToast} aria-label="Dismiss alert">
            <X className="h-3.5 w-3.5 opacity-70" />
          </button>
        </div>
      )}

      {settledOverlay && (
        <div
          onClick={onDismissSettled}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        >
          <div
            className={`animate-hammer-stamp flex max-w-md flex-col items-center gap-3 rounded-3xl border-4 px-7 py-6 text-center shadow-2xl ${
              settledOverlay.snap.outcome === 'sold'
                ? 'border-amber-300 bg-gradient-to-br from-amber-500 via-yellow-400 to-amber-500 text-black'
                : 'border-zinc-400 bg-zinc-900 text-zinc-100'
            }`}
          >
            {settledOverlay.snap.outcome === 'sold' && settledOverlay.snap.winner_club_name ? (
              <ClubCrest club={settledClub} fallbackName={settledOverlay.snap.winner_club_name} size="lg" />
            ) : (
              <Hammer className="h-10 w-10" />
            )}
            <p className="text-xs font-black uppercase tracking-[0.22em]">
              {settledOverlay.snap.outcome === 'sold' ? 'Lot Sold · Entering Club Vault' : 'Lot Went Unsold'}
            </p>
            <p className="text-2xl font-black">{settledOverlay.snap.player_name}</p>
            {settledOverlay.snap.outcome === 'sold' ? (
              <p className="text-sm font-extrabold">
                {settledOverlay.snap.winner_club_name} ({settledOverlay.snap.winner_manager_name}) ·{' '}
                {formatPrice(settledOverlay.snap.price, { includeBaseWhenConverted: true })}
              </p>
            ) : (
              <p className="text-xs opacity-80">Moved to Unsold Player Market for optional Re-Auction.</p>
            )}
          </div>
        </div>
      )}

      {showWatchlistDrawer && (
        <div className="rounded-2xl border border-amber-500/35 bg-white/95 p-4 shadow-md dark:bg-[#0d111a]/95">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Your Private Shortlist &amp; Max Bids (Hidden from rivals &amp; AI)
            </h2>
            <Link href="/players" className="text-xs font-bold text-sky-600 underline dark:text-sky-300">
              Manage Watchlist →
            </Link>
          </div>
          {watchlist.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">No targets saved yet. Add players from Player Collection.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {watchlist.map((w) => (
                <div key={w.id} className="rounded-xl border border-slate-900/10 bg-slate-50 p-2.5 text-xs dark:border-white/10 dark:bg-black/40">
                  <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                    <span className="truncate">{w.player?.common_name ?? w.player_id}</span>
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-300">
                      {w.priority.toUpperCase()}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                    {w.player?.position} · Max: <strong>{w.max_personal_bid ? formatPrice(w.max_personal_bid) : 'Unset'}</strong>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {room.status === 'live' && myParticipant && currentPlayer && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-[#07090d]/95 p-3 backdrop-blur-xl lg:hidden">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
            <div className="text-xs text-white">
              <span className="block font-mono font-black text-amber-300">{formatPrice(hasLeader ? currentHigh : startBid)}</span>
              <span className="text-[10px] text-zinc-400">
                Rem: {formatPrice(myParticipant.budget_remaining)} · {secondsLeft}s
              </span>
            </div>
            <div className="flex gap-1.5">
              {[1, 5, 10, 25].map((d) => {
                const amt = hasLeader ? currentHigh + d : startBid + (d === 1 ? 0 : d);
                const dis =
                  bidSubmitting || amt < minNextBid || room.highest_bidder_slot_id === myParticipant.id || myParticipant.budget_remaining < amt;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={dis}
                    onClick={() => onPlaceBid(amt)}
                    className="rounded-lg bg-amber-400 px-2.5 py-2 font-mono text-xs font-black text-black disabled:opacity-35"
                  >
                    +{d}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showClubModal && myParticipant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6">
          <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-amber-500/35 bg-white p-4 shadow-2xl dark:bg-[#090d16]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Switch Club by Division</h3>
              <button
                type="button"
                onClick={onCloseClubModal}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-black"
              >
                <X className="h-3.5 w-3.5" /> Close
              </button>
            </div>
            <DivisionClubPicker
              clubs={clubs}
              leagues={leagues}
              selectedClubId={myParticipant.club_id}
              onSelectClub={(c) => {
                onSelectClub(c.id);
                onCloseClubModal();
              }}
              compact
            />
          </div>
        </div>
      )}
    </>
  );
}

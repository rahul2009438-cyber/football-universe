'use client';

import React from 'react';
import { ChevronLeft, ChevronRight, Download, History } from 'lucide-react';
import { PlayerCard } from '@/components/PlayerCard';
import type { AuctionRoom, Player, PurchaseRecord, RankingEntry, RoomParticipant } from '@/types/football';

interface AuctionCompletedPanelsProps {
  room: AuctionRoom;
  userId: string | null;
  participants: RoomParticipant[];
  rankings: RankingEntry[];
  orderedReplayPurchases: PurchaseRecord[];
  replayIndex: number;
  setReplayIndex: React.Dispatch<React.SetStateAction<number>>;
  unsoldPlayers: Player[];
  selectedReauctionIds: string[];
  setSelectedReauctionIds: React.Dispatch<React.SetStateAction<string[]>>;
  onStartReauction: () => void;
  formatPrice: (eurM: number, opts?: { includeBaseWhenConverted?: boolean }) => string;
}

export function AuctionCompletedSubPanels({
  room,
  userId,
  participants,
  rankings,
  orderedReplayPurchases,
  replayIndex,
  setReplayIndex,
  unsoldPlayers,
  selectedReauctionIds,
  setSelectedReauctionIds,
  onStartReauction,
  formatPrice,
}: AuctionCompletedPanelsProps) {
  return (
    <>
      {/* Auction Replay Stepper */}
      {orderedReplayPurchases.length > 0 && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 text-xs">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-extrabold text-sky-800 dark:text-sky-200">
              <History className="h-3.5 w-3.5" /> Auction Replay ({replayIndex + 1}/{orderedReplayPurchases.length})
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setReplayIndex((i) => Math.max(0, i - 1))}
                className="rounded border border-sky-500/30 bg-white/80 p-1 text-slate-900 dark:bg-black/40 dark:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setReplayIndex((i) => Math.min(orderedReplayPurchases.length - 1, i + 1))}
                className="rounded border border-sky-500/30 bg-white/80 p-1 text-slate-900 dark:bg-black/40 dark:text-white"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {(() => {
            const rp = orderedReplayPurchases[replayIndex];
            const wp = participants.find((p) => p.id === rp?.participant_id);
            if (!rp) return null;
            return (
              <p className="font-semibold text-slate-800 dark:text-zinc-200">
                Lot #{rp.lot_number}: <strong>{rp.player?.common_name ?? rp.player_id}</strong> ({rp.player?.position}) → SOLD to{' '}
                <strong>{wp?.club_name ?? 'Club'}</strong> for{' '}
                <span className="text-amber-600 dark:text-amber-300">{formatPrice(rp.price, { includeBaseWhenConverted: true })}</span>
              </p>
            );
          })()}
        </div>
      )}

      {/* Unsold Player Market & Controlled Re-Auction Round */}
      {unsoldPlayers.length > 0 && (
        <div className="space-y-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold text-amber-800 dark:text-amber-200">
              Unsold Player Market ({unsoldPlayers.length} available)
            </span>
            {room.host_user_id === userId && (
              <button
                type="button"
                disabled={selectedReauctionIds.length === 0}
                onClick={onStartReauction}
                className="rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-black disabled:opacity-40"
              >
                Launch Re-Auction ({selectedReauctionIds.length})
              </button>
            )}
          </div>
          <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
            {unsoldPlayers.map((up) => {
              const picked = selectedReauctionIds.includes(up.id);
              return (
                <button
                  key={up.id}
                  type="button"
                  onClick={() =>
                    setSelectedReauctionIds((prev) =>
                      prev.includes(up.id) ? prev.filter((x) => x !== up.id) : [...prev, up.id],
                    )
                  }
                  className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                    picked
                      ? 'border-amber-500 bg-amber-400 text-black'
                      : 'border-slate-900/10 bg-white/80 text-slate-700 dark:border-white/10 dark:bg-black/40 dark:text-zinc-200'
                  }`}
                >
                  {up.common_name} ({up.position}) · {formatPrice(up.base_auction_value)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {rankings.slice(0, 3).map((r) => {
        const p = participants.find((x) => x.id === r.participant_id);
        return (
          <div key={r.id} className="rounded-xl border border-slate-900/10 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-black/40">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                #{r.overall_rank} · {p?.club_name}
              </span>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-300">Balance Index {r.metrics.composite_index}</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">{r.explanation}</p>
          </div>
        );
      })}
    </>
  );
}

export function InspectedVaultRoster({
  inspectedSlot,
  inspectedPurchases,
  formatPrice,
  onDownloadCard,
}: {
  inspectedSlot: RoomParticipant | null;
  inspectedPurchases: PurchaseRecord[];
  formatPrice: (eurM: number) => string;
  onDownloadCard: (player: Player, clubName: string, price: number) => void;
}) {
  if (!inspectedSlot) return null;

  return (
    <div className="rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
          {inspectedSlot.club_name} Vault ({inspectedPurchases.length})
        </h3>
        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-300">
          {formatPrice(inspectedSlot.budget_remaining)} left
        </span>
      </div>
      {inspectedPurchases.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-zinc-500">No players purchased in this club vault yet.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {inspectedPurchases.map(
            (pur) =>
              pur.player && (
                <PlayerCard
                  key={pur.id}
                  player={pur.player}
                  compact
                  pricePaid={pur.price}
                  actionSlot={
                    <button
                      type="button"
                      onClick={() => onDownloadCard(pur.player!, inspectedSlot.club_name, pur.price)}
                      title="Download Shareable Signing Graphic"
                      className="rounded-lg border border-amber-400/40 bg-amber-400/15 p-1.5 text-amber-300 hover:bg-amber-400/30"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  }
                />
              ),
          )}
        </div>
      )}
    </div>
  );
}

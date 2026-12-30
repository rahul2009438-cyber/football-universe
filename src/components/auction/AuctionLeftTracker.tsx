'use client';

import React from 'react';
import { Bot, ChevronDown, ChevronUp, User } from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import type { AuctionRoom, Club, Position, PurchaseRecord, RoomParticipant } from '@/types/football';

interface AuctionLeftTrackerProps {
  room: AuctionRoom;
  participants: RoomParticipant[];
  purchases: PurchaseRecord[];
  myParticipant: RoomParticipant | null;
  myPurchases: PurchaseRecord[];
  myMissingPositions: { pos: Position; have: number; need: number }[];
  clubMap: Map<string, Club>;
  inspectSlotId: string | null;
  setInspectSlotId: (id: string) => void;
  showTrackerDrawer: boolean;
  setShowTrackerDrawer: (v: boolean) => void;
  formatPrice: (eurM: number) => string;
}

export function AuctionLeftTracker({
  room,
  participants,
  purchases,
  myParticipant,
  myPurchases,
  myMissingPositions,
  clubMap,
  inspectSlotId,
  setInspectSlotId,
  showTrackerDrawer,
  setShowTrackerDrawer,
  formatPrice,
}: AuctionLeftTrackerProps) {
  return (
    <div className="space-y-2.5 rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm lg:col-span-3 dark:border-white/10 dark:bg-[#0d111a]/90">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
          Live Squad Tracker (10)
        </h2>
        <button
          type="button"
          onClick={() => setShowTrackerDrawer(!showTrackerDrawer)}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-300"
        >
          {showTrackerDrawer ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          {showTrackerDrawer ? 'Compact' : 'Expand'}
        </button>
      </div>

      {/* Squad Completion Tracker & Position Alerts for My Club */}
      {myParticipant && (
        <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px]">
          <div className="flex items-center justify-between font-bold text-amber-800 dark:text-amber-200">
            <span>Squad Progress</span>
            <span>
              {myPurchases.length}/{room.config.squad_size}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-black/20">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${Math.min(100, Math.round((myPurchases.length / Math.max(1, room.config.squad_size)) * 100))}%` }}
            />
          </div>
          {myMissingPositions.length > 0 && (
            <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
              Needs: {myMissingPositions.map((m) => `${m.need - m.have} ${m.pos}`).join(' · ')}
            </p>
          )}
        </div>
      )}

      <div className="space-y-2">
        {participants.map((p) => {
          const pPurchases = purchases.filter((x) => x.participant_id === p.id);
          const spent = pPurchases.reduce((s, x) => s + x.price, 0);
          const isLeading = room.highest_bidder_slot_id === p.id;
          const isMe = myParticipant?.id === p.id;
          const club = p.club_id ? clubMap.get(p.club_id) : undefined;

          return (
            <div
              key={p.id}
              onClick={() => setInspectSlotId(p.id)}
              className={`cursor-pointer rounded-xl border p-2.5 transition ${
                isLeading
                  ? 'border-amber-400 bg-amber-400/15 shadow-[0_0_15px_-4px_rgba(212,175,55,0.5)]'
                  : inspectSlotId === p.id
                    ? 'border-sky-400/60 bg-sky-500/10'
                    : 'border-slate-900/10 bg-slate-50 hover:border-amber-400/40 dark:border-white/5 dark:bg-black/35'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <ClubCrest club={club} fallbackName={p.club_name} colors={p.club_colors} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      {p.is_ai ? <Bot className="h-3 w-3 text-purple-400" /> : <User className="h-3 w-3 text-emerald-400" />}
                      <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                        {p.club_name} {isMe && <span className="text-amber-500">(You)</span>}
                      </p>
                    </div>
                    <p className="truncate text-[10px] text-slate-500 dark:text-zinc-400">
                      {p.is_ai ? p.ai_personality : p.manager_name} · {pPurchases.length}/{room.config.squad_size} · Spent{' '}
                      {formatPrice(spent)}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs font-black text-emerald-600 dark:text-emerald-300">
                  {formatPrice(p.budget_remaining)}
                </span>
              </div>

              {showTrackerDrawer && pPurchases.length > 0 && (
                <div className="mt-2 space-y-0.5 border-t border-slate-900/10 pt-1.5 text-[10px] text-slate-700 dark:border-white/10 dark:text-zinc-300">
                  {pPurchases.slice(0, 5).map((pur) => (
                    <div key={pur.id} className="flex justify-between gap-2">
                      <span className="truncate">{pur.player?.common_name ?? pur.player_id}</span>
                      <span className="shrink-0 font-mono font-bold text-amber-600 dark:text-amber-300">
                        {formatPrice(pur.price)}
                      </span>
                    </div>
                  ))}
                  {pPurchases.length > 5 && <p className="text-[9px] text-slate-400">+{pPurchases.length - 5} more players</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

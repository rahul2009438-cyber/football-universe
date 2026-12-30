'use client';

import React from 'react';
import { Ban, BarChart3, Flame, Search, Send, ShieldAlert, Sparkles } from 'lucide-react';
import type {
  AuctionRoom,
  BidRecord,
  Player,
  PurchaseRecord,
  RoomMessage,
  RoomParticipant,
} from '@/types/football';

interface AuctionRightSidebarProps {
  room: AuctionRoom;
  userId: string | null;
  myParticipant: RoomParticipant | null;
  participants: RoomParticipant[];
  allBids: BidRecord[];
  filteredAllBids: BidRecord[];
  purchases: PurchaseRecord[];
  messages: RoomMessage[];
  currentPlayer: Player | null;
  rightTab: 'bids' | 'timeline' | 'stats' | 'fairness';
  setRightTab: (tab: 'bids' | 'timeline' | 'stats' | 'fairness') => void;
  bidSearch: string;
  setBidSearch: (q: string) => void;
  chatInput: string;
  setChatInput: (v: string) => void;
  sendChat: (e: React.FormEvent) => void;
  onToggleMuteParticipant: (participantId: string) => void;
  onReactMessage: (messageId: string, emoji: '🔥' | '👏' | '⚡' | '💎') => void;
  formatPrice: (eurM: number) => string;
}

export function AuctionRightSidebar({
  room,
  userId,
  myParticipant,
  participants,
  allBids,
  filteredAllBids,
  purchases,
  messages,
  currentPlayer,
  rightTab,
  setRightTab,
  bidSearch,
  setBidSearch,
  chatInput,
  setChatInput,
  sendChat,
  onToggleMuteParticipant,
  onReactMessage,
  formatPrice,
}: AuctionRightSidebarProps) {
  return (
    <div className="flex flex-col gap-4 lg:col-span-4">
      <div className="flex gap-1 rounded-xl border border-slate-900/10 bg-white p-1 text-[11px] font-bold dark:border-white/10 dark:bg-[#0d111a]">
        {[
          { id: 'bids', label: 'Live Bids' },
          { id: 'timeline', label: 'Chat' },
          { id: 'stats', label: 'Stats & Heat' },
          { id: 'fairness', label: 'Fairness' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setRightTab(t.id as typeof rightTab)}
            className={`flex-1 rounded-lg py-1.5 transition ${
              rightTab === t.id ? 'bg-amber-400 text-black' : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {rightTab === 'bids' && (
        <div className="space-y-3 rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Live Bid Activity ({filteredAllBids.length})
            </h2>
            <div className="relative">
              <Search className="absolute left-2 top-1.5 h-3 w-3 text-slate-400" />
              <input
                type="text"
                value={bidSearch}
                onChange={(e) => setBidSearch(e.target.value)}
                placeholder="Filter bids..."
                className="w-32 rounded-lg border border-slate-200 bg-slate-50 py-1 pl-6 pr-2 text-[11px] text-slate-900 outline-none dark:border-white/10 dark:bg-black/40 dark:text-white"
              />
            </div>
          </div>
          {filteredAllBids.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-500">Waiting for opening bid on this lot...</p>
          ) : (
            <div className="max-h-[430px] space-y-1.5 overflow-y-auto pr-1">
              {filteredAllBids.map((b, idx) => {
                const bidder = participants.find((p) => p.id === b.participant_id);
                const isMine = myParticipant?.id === b.participant_id;
                const timeStr = new Date(b.created_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                });
                return (
                  <div
                    key={b.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      isMine
                        ? 'border-emerald-500/60 bg-emerald-500/15 font-bold'
                        : idx === 0
                          ? 'border-amber-400/50 bg-amber-400/10 font-bold'
                          : 'border-slate-200 bg-slate-50 dark:border-white/5 dark:bg-black/35'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-slate-900 dark:text-white">
                        {bidder?.is_ai ? bidder.ai_personality : bidder?.manager_name ?? 'Manager'} →{' '}
                        <span className="text-amber-700 dark:text-amber-300">{bidder?.club_name ?? 'Club'}</span>
                        {isMine && (
                          <span className="ml-1.5 rounded bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-black">
                            YOU
                          </span>
                        )}
                        {b.is_auto_bid && <span className="ml-1 text-[10px] text-sky-500">(Auto)</span>}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                        {timeStr} · {b.player_id}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-extrabold text-amber-600 dark:text-amber-300">
                      {formatPrice(b.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {rightTab === 'timeline' && (
        <div className="flex h-[500px] flex-col rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
              Timeline &amp; Room Chat
            </h2>
            {room.host_user_id === userId && (
              <span className="text-[10px] text-slate-500">Host Moderation ON</span>
            )}
          </div>
          {room.host_user_id === userId && participants.some((p) => !p.is_ai && p.user_id !== userId) && (
            <div className="mb-2 flex flex-wrap gap-1 border-b border-slate-200 pb-2 dark:border-white/10">
              {participants
                .filter((p) => !p.is_ai && p.user_id !== userId)
                .map((hp) => {
                  const isMuted = (room.muted_participant_ids ?? []).includes(hp.id);
                  return (
                    <button
                      key={hp.id}
                      type="button"
                      onClick={() => onToggleMuteParticipant(hp.id)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                        isMuted
                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-500'
                          : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300'
                      }`}
                    >
                      <Ban className="h-2.5 w-2.5" />
                      {isMuted ? `Unmute ${hp.manager_name}` : `Mute ${hp.manager_name}`}
                    </button>
                  );
                })}
            </div>
          )}
          <div className="flex-1 space-y-2 overflow-y-auto pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-lg px-2.5 py-1.5 text-xs ${
                  m.message_type === 'sold'
                    ? 'border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                    : m.message_type === 'unsold'
                      ? 'border border-slate-400/30 bg-slate-200/50 text-slate-700 dark:bg-zinc-500/10 dark:text-zinc-300'
                      : m.message_type === 'bid'
                        ? 'bg-amber-500/10 text-amber-900 dark:text-amber-200/90'
                        : m.message_type === 'system'
                          ? 'bg-sky-500/10 text-sky-800 dark:text-sky-200'
                          : 'bg-slate-100 text-slate-900 dark:bg-black/40 dark:text-zinc-200'
                }`}
              >
                <div>
                  <span className="font-bold">{m.sender_name}: </span>
                  <span>{m.content}</span>
                </div>
                {m.message_type === 'chat' && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(['🔥', '👏', '⚡', '💎'] as const).map((emoji) => {
                      const cnt = m.reactions?.[emoji]?.length ?? 0;
                      const reacted = Boolean(userId && m.reactions?.[emoji]?.includes(userId));
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => onReactMessage(m.id, emoji)}
                          className={`rounded px-1.5 py-0.5 text-[10px] border ${
                            reacted
                              ? 'border-amber-400 bg-amber-400/20 font-bold'
                              : 'border-slate-300/60 bg-white/60 dark:border-white/10 dark:bg-black/30'
                          }`}
                        >
                          {emoji} {cnt > 0 ? cnt : ''}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={sendChat} className="mt-3 flex gap-2 border-t border-slate-900/10 pt-3 dark:border-white/10">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              disabled={Boolean(myParticipant && (room.muted_participant_ids ?? []).includes(myParticipant.id))}
              placeholder={
                myParticipant && (room.muted_participant_ids ?? []).includes(myParticipant.id)
                  ? 'You are muted in chat by host'
                  : 'Message managers...'
              }
              className="flex-1 rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-400 disabled:opacity-50 dark:border-white/10 dark:bg-black/50 dark:text-white"
            />
            <button type="submit" className="rounded-xl bg-amber-400 px-3 py-2 text-black" aria-label="Send message">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {rightTab === 'stats' && (
        <div className="space-y-3 rounded-2xl border border-slate-900/10 bg-white/95 p-4 text-xs shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
          <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-300">
            <BarChart3 className="h-4 w-4" />
            Auction Statistics &amp; Bid Heatmap
          </h2>
          {(() => {
            const totalBids = allBids.length;
            const soldCount = purchases.length;
            const highestSale = purchases.reduce((max, p) => (p.price > max ? p.price : max), 0);
            const avgPrice = soldCount > 0 ? Math.round(purchases.reduce((s, p) => s + p.price, 0) / soldCount) : 0;
            const bidsByParticipant = new Map<string, number>();
            const bidsByPlayer = new Map<string, number>();
            for (const b of allBids) {
              bidsByParticipant.set(b.participant_id, (bidsByParticipant.get(b.participant_id) ?? 0) + 1);
              bidsByPlayer.set(b.player_id, (bidsByPlayer.get(b.player_id) ?? 0) + 1);
            }
            const topBidderEntry = [...bidsByParticipant.entries()].sort((a, b) => b[1] - a[1])[0];
            const topBidder = topBidderEntry ? participants.find((p) => p.id === topBidderEntry[0]) : null;
            const heatmapLots = [...bidsByPlayer.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
            const maxHeat = heatmapLots[0]?.[1] ?? 1;

            return (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-slate-100 p-2.5 dark:bg-black/40">
                    <span className="text-[10px] text-slate-500">Total Confirmed Bids</span>
                    <p className="text-base font-black text-slate-900 dark:text-white">{totalBids}</p>
                  </div>
                  <div className="rounded-xl bg-slate-100 p-2.5 dark:bg-black/40">
                    <span className="text-[10px] text-slate-500">Completed Sales</span>
                    <p className="text-base font-black text-emerald-600 dark:text-emerald-400">{soldCount}</p>
                  </div>
                  <div className="rounded-xl bg-slate-100 p-2.5 dark:bg-black/40">
                    <span className="text-[10px] text-slate-500">Highest Sale</span>
                    <p className="text-base font-black text-amber-600 dark:text-amber-300">{formatPrice(highestSale)}</p>
                  </div>
                  <div className="rounded-xl bg-slate-100 p-2.5 dark:bg-black/40">
                    <span className="text-[10px] text-slate-500">Avg Signing Fee</span>
                    <p className="text-base font-black text-sky-600 dark:text-sky-300">{formatPrice(avgPrice)}</p>
                  </div>
                </div>
                {topBidder && (
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5">
                    Most Active Bidder: <strong>{topBidder.club_name}</strong> ({topBidderEntry[1]} bids)
                  </div>
                )}
                <div className="space-y-1.5 pt-1">
                  <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-rose-500">
                    <Flame className="h-3.5 w-3.5" /> Most Contested Lots (Bid Heatmap)
                  </p>
                  {heatmapLots.length === 0 ? (
                    <p className="text-[11px] text-slate-400">No lot activity yet.</p>
                  ) : (
                    heatmapLots.map(([pid, count]) => {
                      const pName =
                        purchases.find((pur) => pur.player_id === pid)?.player?.common_name ??
                        (currentPlayer?.id === pid ? currentPlayer.common_name : pid);
                      const pct = Math.max(15, Math.round((count / maxHeat) * 100));
                      return (
                        <div key={pid} className="space-y-0.5">
                          <div className="flex justify-between text-[11px]">
                            <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">{pName}</span>
                            <span className="font-mono font-bold text-rose-500">{count} bids</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-amber-400 to-rose-500" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {rightTab === 'fairness' && (
        <div className="space-y-3 rounded-2xl border border-slate-900/10 bg-white/95 p-4 text-xs shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
          <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            <ShieldAlert className="h-4 w-4" />
            Auction Fairness &amp; Concurrency Guard
          </h2>
          <p className="text-slate-600 dark:text-zinc-400">
            Every bid is locked via Postgres row-level <code className="text-amber-500">FOR UPDATE</code> transactions to block double purchases, self-outbidding, stale lot bids, and negative budgets.
          </p>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/40">
            <p className="font-bold text-slate-900 dark:text-white">
              Flagged Suspicious / Throttled Attempts: {(room.fairness_flags ?? []).length}
            </p>
            {(room.fairness_flags ?? []).length === 0 ? (
              <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-300">Clean auction room — zero anomalies detected.</p>
            ) : (
              <ul className="mt-1.5 space-y-1 text-[11px] text-rose-600 dark:text-rose-300">
                {(room.fairness_flags ?? []).slice(-6).map((f, idx) => (
                  <li key={idx}>
                    {new Date(f.at).toLocaleTimeString()} · {f.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

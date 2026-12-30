'use client';

import React from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Gavel, Settings2, Star } from 'lucide-react';
import { POOL_MODE_META } from '@/lib/constants';
import type { AuctionRoom, Club, League, Player, RoomParticipant } from '@/types/football';

interface AuctionLobbyControlsProps {
  room: AuctionRoom;
  userId: string | null;
  myParticipant: RoomParticipant | null;
  participants: RoomParticipant[];
  clubs: Club[];
  leagues: League[];
  queuePreviewPlayers: Player[];
  currency: string;
  copied: boolean;
  onCopyInvite: () => void;
  onUpdateSettings: (patch: {
    visibility?: 'public' | 'private';
    countdown_seconds?: number;
    bid_increment?: number;
    round_mode?: 'mixed' | 'positional_rounds';
  }) => void;
  onToggleReady: () => void;
  onClubChange: (clubId: string) => void;
  onOpenClubModal: () => void;
  onToggleFeatured: (playerId: string) => void;
  onMoveQueueItem: (idx: number, dir: -1 | 1) => void;
  formatPrice: (eurM: number) => string;
}

export function AuctionLobbyControls({
  room,
  userId,
  myParticipant,
  participants,
  clubs,
  leagues,
  queuePreviewPlayers,
  currency,
  copied,
  onCopyInvite,
  onUpdateSettings,
  onToggleReady,
  onClubChange,
  onOpenClubModal,
  onToggleFeatured,
  onMoveQueueItem,
  formatPrice,
}: AuctionLobbyControlsProps) {
  return (
    <div className="space-y-5 rounded-2xl border border-amber-500/30 bg-white/95 p-6 shadow-sm dark:bg-[#0d111a]/95">
      <div className="text-center">
        <Gavel className="mx-auto mb-2 h-10 w-10 text-amber-500" />
        <h2 className="text-xl font-black text-slate-900 dark:text-white">Pre-Auction Lobby</h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
          Invite Code <strong className="font-mono text-amber-600 dark:text-amber-300">{room.room_code}</strong> · Currency View:{' '}
          <strong>{currency}</strong>
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs">
        <span className="truncate font-mono text-[11px] text-sky-800 dark:text-sky-200">
          {typeof window !== 'undefined' ? window.location.href : `/auction/${room.room_code}`}
        </span>
        <button
          type="button"
          onClick={onCopyInvite}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-400 px-3 py-1.5 text-[11px] font-extrabold text-black"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Link Copied' : 'Copy Invite Link'}
        </button>
      </div>

      {/* Joined Managers & Ready Status Roster */}
      <div className="space-y-2 rounded-xl border border-slate-900/10 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-black/35">
        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
          <span>
            Human Managers ({participants.filter((p) => !p.is_ai).length}/10) ·{' '}
            {participants.filter((p) => p.is_ai).length} AI Slots
          </span>
          <span>
            {participants.filter((p) => !p.is_ai && p.is_ready).length}/
            {participants.filter((p) => !p.is_ai).length} Ready
          </span>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {participants
            .filter((p) => !p.is_ai)
            .map((hp) => (
              <div
                key={hp.id}
                className="flex items-center justify-between rounded-lg border border-slate-900/10 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-black/45"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-slate-900 dark:text-white">
                    {hp.manager_name} {hp.user_id === room.host_user_id ? '★ Host' : ''}
                  </p>
                  <p className="truncate text-[10px] text-slate-500 dark:text-zinc-400">
                    {hp.club_name} · {formatPrice(hp.budget_starting)}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    hp.is_ready
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {hp.is_ready ? 'Ready' : 'Waiting'}
                </span>
              </div>
            ))}
        </div>
      </div>

      {/* Host Private Room Controls */}
      {room.host_user_id === userId && (
        <div className="space-y-2 rounded-xl border border-purple-500/30 bg-purple-500/10 p-3 text-xs">
          <p className="flex items-center gap-1.5 font-extrabold text-purple-800 dark:text-purple-200">
            <Settings2 className="h-3.5 w-3.5" /> Host Room Controls
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onUpdateSettings({ visibility: room.visibility === 'private' ? 'public' : 'private' })}
              className="rounded-lg border border-purple-400/40 bg-white/80 py-1.5 text-[11px] font-bold text-slate-900 dark:bg-black/40 dark:text-white"
            >
              {room.visibility === 'private' ? 'Private Room' : 'Public Room'}
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ countdown_seconds: room.config.countdown_seconds === 15 ? 25 : 15 })}
              className="rounded-lg border border-purple-400/40 bg-white/80 py-1.5 text-[11px] font-bold text-slate-900 dark:bg-black/40 dark:text-white"
            >
              Timer: {room.config.countdown_seconds}s
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ bid_increment: room.config.bid_increment === 1 ? 2 : 1 })}
              className="rounded-lg border border-purple-400/40 bg-white/80 py-1.5 text-[11px] font-bold text-slate-900 dark:bg-black/40 dark:text-white"
            >
              Min Inc: €{room.config.bid_increment}M
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  round_mode: room.config.round_mode === 'positional_rounds' ? 'mixed' : 'positional_rounds',
                })
              }
              className="col-span-3 rounded-lg border border-purple-400/40 bg-white/80 py-1.5 text-[11px] font-bold text-slate-900 dark:bg-black/40 dark:text-white"
            >
              Sequence: {room.config.round_mode === 'positional_rounds' ? 'Position Rounds (GK→DEF→MID→FWD)' : 'Mixed Random Sequence'}
            </button>
          </div>
        </div>
      )}

      {myParticipant && (
        <div className="space-y-3 rounded-xl border border-slate-900/10 bg-slate-50 p-4 dark:border-white/10 dark:bg-black/40">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">Your Ready Status</span>
            <button
              type="button"
              onClick={onToggleReady}
              className={`rounded-lg px-3 py-1 text-xs font-extrabold ${
                myParticipant.is_ready ? 'bg-emerald-500 text-black' : 'bg-amber-400 text-black'
              }`}
            >
              {myParticipant.is_ready ? 'Ready ✓' : 'Mark Ready'}
            </button>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-zinc-300">Switch Your Club</label>
              <button
                type="button"
                onClick={onOpenClubModal}
                className="text-[10px] font-bold text-sky-600 hover:underline dark:text-sky-300"
              >
                Choose by Division →
              </button>
            </div>
            <select
              value={myParticipant.club_id ?? ''}
              onChange={(e) => onClubChange(e.target.value)}
              className="w-full rounded-xl border border-slate-900/15 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/70 dark:text-white"
            >
              {leagues.length > 0
                ? leagues.map((lg) => {
                    const lgClubs = clubs.filter((c) => c.league_id === lg.id);
                    if (lgClubs.length === 0) return null;
                    return (
                      <optgroup key={lg.id} label={`${lg.name} (${lg.country})`}>
                        {lgClubs.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })
                : clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.country})
                    </option>
                  ))}
            </select>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-900/10 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35">
          <p className="text-slate-500 dark:text-zinc-400">Budget ({room.config.budget_mode ?? 'preset'})</p>
          <p className="mt-0.5 font-extrabold text-slate-900 dark:text-white">
            {room.config.budget_mode === 'random'
              ? `${formatPrice(room.config.random_budget_min ?? 500)}–${formatPrice(room.config.random_budget_max ?? 900)}`
              : formatPrice(room.config.starting_budget)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-900/10 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35">
          <p className="text-slate-500 dark:text-zinc-400">Squad Cap</p>
          <p className="mt-0.5 font-extrabold text-slate-900 dark:text-white">{room.config.squad_size} Players</p>
        </div>
        <div className="rounded-xl border border-slate-900/10 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35">
          <p className="text-slate-500 dark:text-zinc-400">Pool &amp; Timer</p>
          <p className="mt-0.5 font-extrabold text-slate-900 dark:text-white">
            {room.player_queue.length || room.config.player_pool_size} lots · {room.config.countdown_seconds}s
          </p>
          <p className="mt-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
            {POOL_MODE_META[room.config.pool_mode ?? 'classic_random']?.label ?? 'Classic Random'}
          </p>
        </div>
      </div>

      {/* Auction Draft Room & Host Queue Manager */}
      {queuePreviewPlayers.length > 0 && (
        <div className="space-y-2 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <p className="font-extrabold text-slate-900 dark:text-amber-200">
              Auction Draft Room Queue ({queuePreviewPlayers.length} verified lots · Same sequence for all 10 clubs)
            </p>
          </div>
          <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
            {queuePreviewPlayers.map((qp, idx) => {
              const isFeatured = (room.featured_player_ids ?? []).includes(qp.id);
              return (
                <div
                  key={qp.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-900/10 bg-white/85 px-2.5 py-1.5 dark:border-white/10 dark:bg-black/45"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="font-mono text-[10px] text-slate-400">#{idx + 1}</span>
                    <span className="truncate font-bold text-slate-900 dark:text-white">{qp.common_name}</span>
                    <span className="text-[10px] text-slate-500">{qp.position}</span>
                    {isFeatured && (
                      <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-[9px] font-black text-amber-700 dark:text-amber-300">
                        ★ FEATURED
                      </span>
                    )}
                  </div>
                  {room.host_user_id === userId && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleFeatured(qp.id)}
                        title="Toggle Featured Lot"
                        className={`rounded p-1 ${isFeatured ? 'text-amber-500' : 'text-slate-400 hover:text-amber-400'}`}
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveQueueItem(idx, -1)}
                        className="rounded p-0.5 text-slate-500 hover:text-white disabled:opacity-30"
                        title="Move up"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx >= queuePreviewPlayers.length - 1}
                        onClick={() => onMoveQueueItem(idx, 1)}
                        className="rounded p-0.5 text-slate-500 hover:text-white disabled:opacity-30"
                        title="Move down"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

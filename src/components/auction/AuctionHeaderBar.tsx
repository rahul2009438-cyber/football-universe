'use client';

import React from 'react';
import Link from 'next/link';
import {
  Camera,
  Check,
  Copy,
  Eye,
  LayoutGrid,
  Palette,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Trophy,
  Users,
  Vault,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ArtStyle, AuctionRoom, RoomParticipant } from '@/types/football';

interface AuctionHeaderBarProps {
  room: AuctionRoom;
  userId: string | null;
  myParticipant: RoomParticipant | null;
  allHumansTaken: boolean;
  reconnecting: boolean;
  artStyle: ArtStyle;
  toggleArtStyle: () => void;
  soundEnabled: boolean;
  setSoundEnabled: (v: boolean) => void;
  soundVolume: number;
  setSoundVolume: (v: number) => void;
  showWatchlistDrawer: boolean;
  setShowWatchlistDrawer: (v: boolean) => void;
  watchlistCount: number;
  copied: boolean;
  onRefresh: () => void;
  onCopyInvite: () => void;
  onJoinRoom: () => void;
  onStartAuction: () => void;
  onPauseAuction: () => void;
  onResumeAuction: () => void;
  onRematch: () => void;
}

export function AuctionHeaderBar({
  room,
  userId,
  myParticipant,
  allHumansTaken,
  reconnecting,
  artStyle,
  toggleArtStyle,
  soundEnabled,
  setSoundEnabled,
  soundVolume,
  setSoundVolume,
  showWatchlistDrawer,
  setShowWatchlistDrawer,
  watchlistCount,
  copied,
  onRefresh,
  onCopyInvite,
  onJoinRoom,
  onStartAuction,
  onPauseAuction,
  onResumeAuction,
  onRematch,
}: AuctionHeaderBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm sm:px-6 dark:border-white/10 dark:bg-[#0d111a]/95">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-amber-500/20 px-2.5 py-0.5 font-mono text-xs font-extrabold text-amber-700 dark:text-amber-300">
            {room.room_code}
          </span>
          <span className="rounded-full border border-slate-900/10 bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300">
            {room.mode} · {room.ai_difficulty} AI
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
              room.status === 'live'
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                : room.status === 'completed'
                  ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                  : 'bg-amber-500/20 text-amber-700 dark:text-amber-200'
            }`}
          >
            {room.status}
          </span>
          {reconnecting && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-200"
            >
              <RefreshCw className="h-3 w-3 animate-spin" /> Reconnecting…
            </button>
          )}
          {!myParticipant && (
            <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-200">
              <Eye className="h-3 w-3" /> Spectator Mode
            </span>
          )}
        </div>
        <h1 className="mt-1 text-xl font-black text-slate-900 sm:text-2xl dark:text-white">{room.name}</h1>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/vault?room=${room.room_code}`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-200"
        >
          <Vault className="h-3.5 w-3.5" />
          Club Vaults
        </Link>

        <button
          type="button"
          onClick={toggleArtStyle}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-900/10 bg-slate-100 px-2.5 py-2 text-xs font-bold text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200"
        >
          {artStyle === 'anime' ? <Palette className="h-3.5 w-3.5 text-amber-500" /> : <Camera className="h-3.5 w-3.5 text-sky-400" />}
          {artStyle === 'anime' ? 'Anime' : 'Real'}
        </button>

        <div className="flex items-center gap-1.5 rounded-xl border border-slate-900/10 bg-slate-100 px-2.5 py-1.5 dark:border-white/10 dark:bg-white/5">
          <button type="button" onClick={() => setSoundEnabled(!soundEnabled)} aria-label="Sound toggle">
            {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-500" /> : <VolumeX className="h-4 w-4 text-zinc-400" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={soundVolume}
            onChange={(e) => setSoundVolume(Number(e.target.value))}
            className="w-14 accent-amber-400"
            aria-label="Sound volume"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowWatchlistDrawer(!showWatchlistDrawer)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-200"
        >
          <Eye className="h-3.5 w-3.5" />
          Watchlist ({watchlistCount})
        </button>

        <button
          type="button"
          onClick={onCopyInvite}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/10 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 dark:border-white/15 dark:bg-white/5 dark:text-zinc-200"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Invite'}
        </button>

        {!myParticipant && !allHumansTaken && room.status !== 'completed' && (
          <button
            type="button"
            onClick={onJoinRoom}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-4 py-2 text-xs font-extrabold text-black hover:brightness-110"
          >
            <Users className="h-3.5 w-3.5" />
            Take Slot
          </button>
        )}

        {room.status === 'lobby' && room.host_user_id === userId && (
          <button
            type="button"
            onClick={onStartAuction}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2 text-xs font-extrabold text-black shadow-lg hover:brightness-110"
          >
            <Play className="h-3.5 w-3.5" />
            Launch Auction
          </button>
        )}

        {room.status === 'live' && room.host_user_id === userId && (
          <button
            type="button"
            onClick={onPauseAuction}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/20 px-3.5 py-2 text-xs font-extrabold text-amber-800 dark:text-amber-200 hover:brightness-110"
          >
            <Pause className="h-3.5 w-3.5" />
            Pause
          </button>
        )}

        {room.status === 'paused' && room.host_user_id === userId && (
          <button
            type="button"
            onClick={onResumeAuction}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-black hover:brightness-110"
          >
            <Play className="h-3.5 w-3.5" />
            Resume
          </button>
        )}

        {room.status === 'completed' && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onRematch}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 px-3 py-2 text-xs font-extrabold text-sky-700 dark:text-sky-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Rematch
            </button>
            <Link href={`/squad?room=${room.room_code}`} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-black">
              <LayoutGrid className="h-3.5 w-3.5" /> Squad Builder
            </Link>
            <Link href={`/rankings?room=${room.room_code}`} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-black">
              <Trophy className="h-3.5 w-3.5" /> Rankings
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

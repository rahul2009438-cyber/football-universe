'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Bookmark, Eye, Save, ShieldCheck, Trash2, Trophy, User } from 'lucide-react';
import { PlayerCard } from '@/components/PlayerCard';
import { ClubCrest } from '@/components/ClubCrest';
import { useThemeArt } from '@/components/ThemeArtProvider';
import type { Club, Player, WatchlistItem } from '@/types/football';

export default function ProfilePage() {
  const { formatPrice } = useThemeArt();
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [country, setCountry] = useState('Global');
  const [isPublic, setIsPublic] = useState(true);
  const [preferredClubId, setPreferredClubId] = useState('');
  const [clubs, setClubs] = useState<Club[]>([]);
  const [collection, setCollection] = useState<{ id: string; player: Player }[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [participations, setParticipations] = useState<number>(0);
  const [progression, setProgression] = useState<{
    xp: number;
    level: number;
    title: string;
    progressPct: number;
    followers: number;
    following: number;
  } | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/clubs')
      .then((r) => r.json())
      .then((d) => setClubs(d.clubs ?? []));

    fetch('/api/community')
      .then((r) => r.json())
      .then((d) => {
        if (d?.myProgression) setProgression(d.myProgression);
      })
      .catch(() => {});

    fetch('/api/profile')
      .then((r) => r.json())
      .then((d) => {
        if (!d.profile && (!d.collection || d.collection.length === 0) && (!d.watchlist || d.watchlist.length === 0)) {
          setSignedIn(false);
        } else {
          setSignedIn(true);
        }
        if (d.profile) {
          setDisplayName(d.profile.display_name ?? '');
          setBio(d.profile.bio ?? '');
          setCountry(d.profile.country ?? 'Global');
          setIsPublic(d.profile.is_public ?? true);
          setPreferredClubId(d.profile.preferred_club_id ?? '');
        }
        setCollection(d.collection ?? []);
        setWatchlist(d.watchlist ?? []);
        setParticipations(d.participations ?? 0);
      });
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        display_name: displayName || 'Club Manager',
        preferred_club_id: preferredClubId || null,
        bio,
        country: country || 'Global',
        is_public: isPublic,
      }),
    });
    const d = await res.json();
    setMsg(res.ok ? 'Manager profile updated!' : d.error || 'Please sign in first.');
  }

  async function removeWatchlistItem(playerId: string) {
    const res = await fetch(`/api/watchlist?player_id=${encodeURIComponent(playerId)}`, { method: 'DELETE' });
    if (res.ok) {
      setWatchlist((prev) => prev.filter((w) => w.player_id !== playerId));
    }
  }

  const favoriteClub = clubs.find((c) => c.id === preferredClubId) ?? null;

  const achievements = [
    {
      title: 'Club Founder',
      desc: 'Signed in as an official Football Universe manager',
      earned: signedIn === true,
    },
    {
      title: 'Global Scout',
      desc: 'Saved at least 3 players to Scouted Collection',
      earned: collection.length >= 3,
    },
    {
      title: 'Shortlist Tactician',
      desc: 'Prepared private auction max-bid targets in Watchlist',
      earned: watchlist.length >= 1,
    },
    {
      title: 'Auction Veteran',
      desc: 'Competed in live 10-club auction rooms',
      earned: participations >= 1,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-600 dark:text-amber-300">
            <User className="h-3.5 w-3.5" />
            Manager Dossier, Stats, Watchlist &amp; Collection
          </div>
          <h1 className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">Manager Profile</h1>
        </div>
        {favoriteClub && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white/95 px-3.5 py-2 shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
            <ClubCrest club={favoriteClub} size="sm" />
            <div className="text-xs">
              <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-zinc-400">Representing</p>
              <p className="font-extrabold text-slate-900 dark:text-white">{favoriteClub.name}</p>
            </div>
          </div>
        )}
      </div>

      {signedIn === false && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
          You are browsing as a guest.{' '}
          <Link href="/auth" className="font-extrabold underline">
            Sign in or create a 1-click manager account
          </Link>{' '}
          to save your profile, private watchlist, and scouted cards.
        </div>
      )}

      {/* Manager Stats Overview */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-zinc-400">Auction Rooms</p>
          <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{participations}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-zinc-400">Scouted Cards</p>
          <p className="mt-1 text-2xl font-black text-amber-600 dark:text-amber-300">{collection.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-zinc-400">Private Watchlist</p>
          <p className="mt-1 text-2xl font-black text-sky-600 dark:text-sky-300">{watchlist.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-zinc-400">Manager Progression</p>
          <p className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-300">
            Lv.{progression?.level ?? 1} · {progression?.xp ?? 0} XP
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            {progression?.title ?? 'Academy Scout'} · {progression?.followers ?? 0} followers
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={saveProfile}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/95 lg:col-span-7"
        >
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Club &amp; Identity Settings</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                Manager Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Rahul Dutta"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                Favorite Real-World Club
              </label>
              <select
                value={preferredClubId}
                onChange={(e) => setPreferredClubId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
              >
                <option value="" className="bg-white text-slate-900 dark:bg-zinc-900 dark:text-white">
                  Select Club
                </option>
                {clubs.map((c) => (
                  <option key={c.id} value={c.id} className="bg-white text-slate-900 dark:bg-zinc-900 dark:text-white">
                    {c.name} ({c.country})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                Country / Community
              </label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="India, England, Spain, Brazil..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="accent-amber-400"
                />
                Public Manager Directory &amp; Activity Visibility
              </label>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
              Tactical Philosophy / Bio
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Positional football, disciplined auction budgets, and balanced spine..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
            />
          </div>
          {msg && <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-300">{msg}</p>}
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-black shadow-sm hover:brightness-105"
          >
            <Save className="h-4 w-4" />
            Save Manager Profile
          </button>
        </form>

        {/* Achievement Badges */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/95 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <Trophy className="h-4 w-4 text-amber-500 dark:text-amber-300" />
            Manager Achievement Badges
          </h2>
          <div className="space-y-2.5">
            {achievements.map((a) => (
              <div
                key={a.title}
                className={`flex items-start gap-3 rounded-xl border p-3 ${
                  a.earned
                    ? 'border-emerald-500/40 bg-emerald-50/70 dark:border-emerald-400/35 dark:bg-emerald-500/10'
                    : 'border-slate-200 bg-slate-50/70 opacity-65 dark:border-white/10 dark:bg-black/30'
                }`}
              >
                <Award
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    a.earned ? 'text-emerald-600 dark:text-emerald-300' : 'text-slate-400 dark:text-zinc-500'
                  }`}
                />
                <div className="text-xs">
                  <p className="font-extrabold text-slate-900 dark:text-white">
                    {a.title} {a.earned ? '✓' : ''}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-400">{a.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Private Auction Watchlist */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-white">
            <Eye className="h-4 w-4 text-sky-600 dark:text-sky-300" />
            Private Auction Watchlist ({watchlist.length})
          </h2>
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
            <ShieldCheck className="h-3 w-3" />
            Private — never visible to AI or other managers
          </span>
        </div>

        {watchlist.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            No private watchlist targets yet. Open{' '}
            <Link href="/players" className="font-bold text-sky-600 underline dark:text-sky-300">
              Player Collection
            </Link>{' '}
            to set target priorities and private max bids before entering an auction.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {watchlist.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                    {w.player?.common_name ?? w.player_id}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {w.player?.position ?? '—'} · Priority {w.priority} · Private Max{' '}
                    {w.max_personal_bid ? formatPrice(w.max_personal_bid) : '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeWatchlistItem(w.player_id)}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-rose-600 hover:bg-rose-500/20 dark:text-rose-300"
                  aria-label="Remove from watchlist"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Scouted Cards */}
      <div className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-white">
          <Bookmark className="h-4 w-4 text-amber-600 dark:text-amber-300" />
          Scouted Player Collection ({collection.length})
        </h2>
        {collection.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            No cards saved yet. Visit{' '}
            <Link href="/players" className="font-bold text-amber-600 underline dark:text-amber-300">
              Player Collection
            </Link>{' '}
            to scout players.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {collection.map((c) => c.player && <PlayerCard key={c.id} player={c.player} />)}
          </div>
        )}
      </div>
    </div>
  );
}

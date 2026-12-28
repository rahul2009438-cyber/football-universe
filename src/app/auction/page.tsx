'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Bot, Gavel, Lock, Plus, Settings2, Users, Globe } from 'lucide-react';
import { DEFAULT_ROOM_CONFIG } from '@/lib/constants';
import { createClient } from '@/lib/supabase/client';
import type { Club, League } from '@/types/football';

interface RoomListItem {
  id: string;
  room_code: string;
  name: string;
  visibility: 'public' | 'private';
  status: string;
  human_count: number;
  ai_count: number;
  total_slots: number;
  config: typeof DEFAULT_ROOM_CONFIG;
}

export default function AuctionLobbyPage() {
  const router = useRouter();
  const [rooms, setRooms] = useState<RoomListItem[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [isAuthed, setIsAuthed] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [roomName, setRoomName] = useState('Champions Elite Auction');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [clubId, setClubId] = useState('real-madrid');
  const [startingBudget, setStartingBudget] = useState(DEFAULT_ROOM_CONFIG.starting_budget);
  const [squadSize, setSquadSize] = useState(DEFAULT_ROOM_CONFIG.squad_size);
  const [startingBid, setStartingBid] = useState(DEFAULT_ROOM_CONFIG.starting_bid);
  const [bidIncrement, setBidIncrement] = useState(DEFAULT_ROOM_CONFIG.bid_increment);
  const [countdownSeconds, setCountdownSeconds] = useState(DEFAULT_ROOM_CONFIG.countdown_seconds);
  const [poolSize, setPoolSize] = useState(DEFAULT_ROOM_CONFIG.player_pool_size);
  const [selectedLeagues, setSelectedLeagues] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setIsAuthed(Boolean(data.user)));

    fetch('/api/rooms')
      .then((r) => r.json())
      .then((d) => setRooms(d.rooms ?? []));

    fetch('/api/clubs')
      .then((r) => r.json())
      .then((d) => {
        setClubs(d.clubs ?? []);
        setLeagues(d.leagues ?? []);
      });
  }, []);

  async function handleInstantSignIn() {
    setError(null);
    const res = await fetch('/api/auth/demo', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Could not create manager session');
      return;
    }
    const supabase = createClient();
    await supabase.auth.signInWithPassword({ email: data.email, password: data.password });
    setIsAuthed(true);
    router.refresh();
  }

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: roomName,
          visibility,
          club_id: clubId,
          config: {
            starting_budget: startingBudget,
            squad_size: squadSize,
            starting_bid: startingBid,
            bid_increment: bidIncrement,
            countdown_seconds: countdownSeconds,
            player_pool_size: poolSize,
            allowed_leagues: selectedLeagues,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Room creation failed');
      router.push(`/auction/${data.room.room_code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setCreating(false);
    }
  }

  function handleJoinByCode(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length >= 4) {
      router.push(`/auction/${cleaned}`);
    }
  }

  function toggleLeague(id: string) {
    setSelectedLeagues((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-300">
            <Gavel className="h-3.5 w-3.5" />
            10-Slot Server-Authoritative Multiplayer Engine
          </div>
          <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Live Auction Arena</h1>
          <p className="text-xs text-zinc-400">
            Every room enforces 10 active club slots (Humans + Strategic AI Managers). Configure budgets, rules &amp; join via code.
          </p>
        </div>

        <form onSubmit={handleJoinByCode} className="flex items-center gap-2">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Room Code (e.g. FU8492)"
            maxLength={8}
            className="w-44 rounded-xl border border-white/15 bg-black/50 px-3 py-2 font-mono text-xs font-bold uppercase text-white outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-400/15 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/25"
          >
            Join Room <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>

      {!isAuthed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/35 bg-sky-500/10 p-4">
          <div>
            <p className="text-sm font-bold text-white">Manager Authentication Required to Bid or Host</p>
            <p className="text-xs text-zinc-300">Sign in with your account or spin up a 1-click verified manager session.</p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/auth" className="rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 text-xs font-bold text-white">
              Sign In Page
            </Link>
            <button
              type="button"
              onClick={handleInstantSignIn}
              className="rounded-xl bg-sky-400 px-4 py-2 text-xs font-extrabold text-black hover:brightness-110"
            >
              1-Click Instant Manager
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Create Room Form */}
        <form
          onSubmit={handleCreateRoom}
          className="space-y-4 rounded-2xl border border-amber-400/25 bg-[#0d111a]/95 p-5 lg:col-span-5"
        >
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-amber-300" />
            <h2 className="text-base font-extrabold text-white">Host a 10-Club Auction Room</h2>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">Room Title</label>
              <input
                type="text"
                required
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-amber-400/50"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">Your Club</label>
                <select
                  value={clubId}
                  onChange={(e) => setClubId(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/60 px-2.5 py-2 text-xs text-white"
                >
                  {clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">Visibility</label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}
                  className="w-full rounded-xl border border-white/10 bg-black/60 px-2.5 py-2 text-xs text-white"
                >
                  <option value="public">Public (Lobby Listed)</option>
                  <option value="private">Private (Invite Link / Code)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Budget (€M)</label>
                <input
                  type="number"
                  min={150}
                  max={3000}
                  value={startingBudget}
                  onChange={(e) => setStartingBudget(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Squad Limit</label>
                <input
                  type="number"
                  min={11}
                  max={25}
                  value={squadSize}
                  onChange={(e) => setSquadSize(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Lot Timer (s)</label>
                <input
                  type="number"
                  min={10}
                  max={60}
                  value={countdownSeconds}
                  onChange={(e) => setCountdownSeconds(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Start Bid (€M)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={startingBid}
                  onChange={(e) => setStartingBid(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Increment (€M)</label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={bidIncrement}
                  onChange={(e) => setBidIncrement(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Player Pool</label>
                <input
                  type="number"
                  min={15}
                  max={90}
                  value={poolSize}
                  onChange={(e) => setPoolSize(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] text-zinc-400">
                Competition Pool Filter (leave empty for All Global Leagues)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {leagues.slice(0, 9).map((l) => {
                  const active = selectedLeagues.includes(l.id);
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => toggleLeague(l.id)}
                      className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                        active
                          ? 'border-amber-400/60 bg-amber-400/20 text-amber-200'
                          : 'border-white/10 bg-black/30 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {l.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {error && <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">{error}</p>}

          <button
            type="submit"
            disabled={creating}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 py-3 text-xs font-extrabold text-black transition hover:brightness-110 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {creating ? 'Creating 10-Slot Room...' : 'Create 10-Manager Room'}
          </button>
        </form>

        {/* Active Rooms List */}
        <div className="space-y-4 lg:col-span-7">
          <h2 className="text-base font-extrabold text-white">Open &amp; Active Rooms</h2>
          {rooms.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-black/30 p-10 text-center text-xs text-zinc-400">
              No active rooms found. Create a room on the left to launch a 10-club auction immediately!
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {rooms.map((r) => (
                <Link
                  key={r.id}
                  href={`/auction/${r.room_code}`}
                  className="group rounded-2xl border border-white/10 bg-[#0d111a]/90 p-4 transition hover:border-amber-400/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                      {r.visibility === 'private' ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                      {r.room_code}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        r.status === 'live'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : r.status === 'completed'
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <p className="mt-2.5 truncate text-base font-extrabold text-white group-hover:text-amber-200">{r.name}</p>
                  <div className="mt-3 flex items-center justify-between text-xs text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-sky-300" /> {r.human_count} Human
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Bot className="h-3.5 w-3.5 text-purple-300" /> {r.ai_count} AI
                    </span>
                    <span className="font-semibold text-zinc-300">Budget €{r.config?.starting_budget ?? 750}M</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
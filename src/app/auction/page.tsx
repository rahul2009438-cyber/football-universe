'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Bot,
  BrainCircuit,
  Gavel,
  Globe,
  Lock,
  Plus,
  Settings2,
  Shuffle,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { DivisionClubPicker } from '@/components/DivisionClubPicker';
import { useThemeArt } from '@/components/ThemeArtProvider';
import { AI_PERSONALITIES, DEFAULT_ROOM_CONFIG, POOL_MODE_META, recommendRoomBudget } from '@/lib/constants';
import { createClient } from '@/lib/supabase/client';
import type { AIDifficulty, AIPersonality, AuctionMode, Club, League, Player, PoolMode, PoolRoundMode, Position } from '@/types/football';

interface RoomListItem {
  id: string;
  room_code: string;
  name: string;
  visibility: 'public' | 'private';
  mode?: AuctionMode;
  ai_difficulty?: AIDifficulty;
  status: string;
  human_count: number;
  ai_count: number;
  total_slots: number;
  config: typeof DEFAULT_ROOM_CONFIG;
}

function AuctionLobbyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { formatPrice, currency } = useThemeArt();
  const paramMode = searchParams.get('mode') as AuctionMode | null;
  const paramClub = searchParams.get('club');
  const paramPoolMode = searchParams.get('pool_mode') as PoolMode | null;
  const paramEventId = searchParams.get('event_id');

  const [mode, setMode] = useState<AuctionMode>(
    paramMode === 'friends' || paramMode === 'matchmaking' ? paramMode : 'ai',
  );
  const [rooms, setRooms] = useState<RoomListItem[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [isAuthed, setIsAuthed] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [roomName, setRoomName] = useState('Universe Champions Auction');
  const [clubId, setClubId] = useState(paramClub || 'real-madrid');
  const [clubPickerMode, setClubPickerMode] = useState<'mine' | 'ai' | null>(null);
  const [aiDifficulty, setAiDifficulty] = useState<AIDifficulty>('standard');
  const [budgetMode, setBudgetMode] = useState<'preset' | 'custom' | 'ai_recommended' | 'random'>('preset');
  const [startingBudget, setStartingBudget] = useState(750);
  const [randomMin, setRandomMin] = useState(550);
  const [randomMax, setRandomMax] = useState(950);
  const [squadSize, setSquadSize] = useState(DEFAULT_ROOM_CONFIG.squad_size);
  const [startingBid, setStartingBid] = useState(DEFAULT_ROOM_CONFIG.starting_bid);
  const [bidIncrement, setBidIncrement] = useState(1);
  const [countdownSeconds, setCountdownSeconds] = useState(DEFAULT_ROOM_CONFIG.countdown_seconds);
  const [poolSize, setPoolSize] = useState(45);
  const [poolMode, setPoolMode] = useState<PoolMode>(
    paramPoolMode && ['legends_only', 'present_stars', 'mixed_universe', 'classic_random', 'custom'].includes(paramPoolMode)
      ? paramPoolMode
      : 'classic_random',
  );
  const [legendsPct, setLegendsPct] = useState<number>(50);
  const [roundMode, setRoundMode] = useState<PoolRoundMode>('mixed');
  const [customPositions, setCustomPositions] = useState<Position[]>([]);
  const [customTalentTier, setCustomTalentTier] = useState<'all' | 'young' | 'experienced'>('all');
  const [customEra, setCustomEra] = useState<'all' | 'classic-icon' | 'modern-legend' | 'active'>('all');
  const [customNationalities, setCustomNationalities] = useState<string[]>([]);
  const [customClubIds, setCustomClubIds] = useState<string[]>([]);
  const [customClubSearch, setCustomClubSearch] = useState('');
  const [leagueSearch, setLeagueSearch] = useState('');
  const [legendaryEnabled, setLegendaryEnabled] = useState(true);
  const [activeEnabled, setActiveEnabled] = useState(true);
  const [poolPreview, setPoolPreview] = useState<{
    eligibleTotal: number;
    eligibleLegends: number;
    eligibleActive: number;
    selectedCount: number;
    byPosition: Record<Position, number>;
    breakdown: { legendsCount: number; activeCount: number };
    explanation: string;
    insufficientTargetNote: string | null;
    previewPlayers: Player[];
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [selectedLeagues, setSelectedLeagues] = useState<string[]>([]);
  const [selectedClubs, setSelectedClubs] = useState<string[]>([]);
  const [selectedPersonalities, setSelectedPersonalities] = useState<AIPersonality[]>([]);
  const [creating, setCreating] = useState(false);
  const [matching, setMatching] = useState(false);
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

  const aiBudgetSuggestion = useMemo(
    () => recommendRoomBudget({ squadSize, poolSize, countdownSeconds }),
    [squadSize, poolSize, countdownSeconds],
  );

  useEffect(() => {
    const t = setTimeout(() => {
      setPreviewLoading(true);
      fetch('/api/pools/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pool_mode: poolMode,
          pool_mix: { legends_pct: legendsPct, active_pct: 100 - legendsPct },
          round_mode: roundMode,
          player_pool_size: poolSize,
          allowed_leagues: selectedLeagues,
          legendary_enabled: poolMode === 'present_stars' ? false : legendaryEnabled,
          active_enabled: poolMode === 'legends_only' ? false : activeEnabled,
          custom_pool:
            poolMode === 'custom'
              ? {
                  positions: customPositions.length ? customPositions : undefined,
                  talent_tier: customTalentTier,
                  era_filter: customEra,
                  include_legends: legendaryEnabled,
                  include_active: activeEnabled,
                  nationalities: customNationalities.length ? customNationalities : undefined,
                  club_ids: customClubIds.length ? customClubIds : undefined,
                  league_ids: selectedLeagues.length ? selectedLeagues : undefined,
                }
              : undefined,
        }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (typeof d?.eligibleTotal === 'number') setPoolPreview(d);
        })
        .finally(() => setPreviewLoading(false));
    }, 260);
    return () => clearTimeout(t);
  }, [poolMode, legendsPct, roundMode, poolSize, selectedLeagues, legendaryEnabled, activeEnabled, customPositions, customTalentTier, customEra, customNationalities, customClubIds]);

  async function ensureAuth(): Promise<boolean> {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) return true;
    const res = await fetch('/api/auth/demo', { method: 'POST' });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Could not create manager session');
      return false;
    }
    await supabase.auth.signInWithPassword({ email: d.email, password: d.password });
    setIsAuthed(true);
    router.refresh();
    return true;
  }

  async function handleInstantSignIn() {
    setError(null);
    await ensureAuth();
  }

  async function handleMatchmaking() {
    setMatching(true);
    setError(null);
    try {
      const ok = await ensureAuth();
      if (!ok) return;
      const res = await fetch('/api/rooms/matchmake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          club_id: clubId,
          pool_mode: poolMode === 'custom' ? 'classic_random' : poolMode,
          pool_mix: { legends_pct: legendsPct, active_pct: 100 - legendsPct },
          round_mode: roundMode,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Matchmaking failed');
      router.push(`/auction/${d.room_code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Matchmaking error');
    } finally {
      setMatching(false);
    }
  }

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const ok = await ensureAuth();
      if (!ok) return;
      const effectiveBudget =
        budgetMode === 'ai_recommended' ? aiBudgetSuggestion.recommended : startingBudget;
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: roomName,
          visibility: mode === 'friends' ? 'private' : 'public',
          mode,
          ai_difficulty: aiDifficulty,
          club_id: clubId,
          event_id: paramEventId || null,
          config: {
            starting_budget: effectiveBudget,
            squad_size: squadSize,
            starting_bid: startingBid,
            bid_increment: bidIncrement,
            countdown_seconds: countdownSeconds,
            player_pool_size: poolSize,
            allowed_leagues: selectedLeagues,
            legendary_enabled: poolMode === 'present_stars' ? false : legendaryEnabled,
            active_enabled: poolMode === 'legends_only' ? false : activeEnabled,
            pool_mode: poolMode,
            pool_mix: { legends_pct: legendsPct, active_pct: 100 - legendsPct },
            round_mode: roundMode,
            custom_pool:
              poolMode === 'custom'
                ? {
                    positions: customPositions.length ? customPositions : undefined,
                    talent_tier: customTalentTier,
                    era_filter: customEra,
                    include_legends: legendaryEnabled,
                    include_active: activeEnabled,
                    nationalities: customNationalities.length ? customNationalities : undefined,
                    club_ids: customClubIds.length ? customClubIds : undefined,
                    league_ids: selectedLeagues.length ? selectedLeagues : undefined,
                  }
                : undefined,
            budget_mode: budgetMode,
            random_budget_min: randomMin,
            random_budget_max: randomMax,
            participating_clubs: selectedClubs,
            ai_personalities: selectedPersonalities,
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

  function toggleItem<T>(arr: T[], val: T, setter: React.Dispatch<React.SetStateAction<T[]>>, maxLen?: number) {
    setter(
      arr.includes(val)
        ? arr.filter((x) => x !== val)
        : maxLen && arr.length >= maxLen
          ? arr
          : [...arr, val],
    );
  }

  const chosenClubObj = clubs.find((c) => c.id === clubId) ?? null;
  const clubsByLeague = useMemo(() => {
    const grouped = new Map<string, Club[]>();
    for (const c of clubs) {
      const list = grouped.get(c.league_id) ?? [];
      list.push(c);
      grouped.set(c.league_id, list);
    }
    return grouped;
  }, [clubs]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-600 dark:text-amber-300">
            <Gavel className="h-3.5 w-3.5" />
            3 Game Modes · 10-Club Server-Authoritative Auctions
          </div>
          <h1 className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl dark:text-white">Live Auction Arena</h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Battle strategic AI managers, invite friends to private rooms, or match online with authenticated managers.
          </p>
        </div>

        <form onSubmit={handleJoinByCode} className="flex items-center gap-2">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Room Code (e.g. FU8492)"
            maxLength={8}
            className="w-44 rounded-xl border border-slate-900/15 bg-white px-3 py-2 font-mono text-xs font-bold uppercase text-slate-900 outline-none focus:border-amber-400 dark:border-white/15 dark:bg-black/50 dark:text-white"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-800 hover:bg-amber-500/25 dark:text-amber-200"
          >
            Join <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>

      {/* Mode Selector Bar */}
      <div className="grid gap-3 md:grid-cols-3">
        {[
          { id: 'ai' as AuctionMode, title: 'Mode A · Play with AI', sub: '1+ humans vs smart AI club managers', icon: Bot },
          { id: 'friends' as AuctionMode, title: 'Mode B · Play with Friends', sub: 'Private invite code & up to 10 humans', icon: Users },
          { id: 'matchmaking' as AuctionMode, title: 'Mode C · Random Matchmaking', sub: 'Public server-allocated online lobby', icon: Shuffle },
        ].map((item) => {
          const Icon = item.icon;
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
                active
                  ? 'border-amber-500 bg-amber-500/15 shadow-md'
                  : 'border-slate-900/10 bg-white/90 hover:border-amber-500/40 dark:border-white/10 dark:bg-[#0d111a]/90'
              }`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-600 dark:text-amber-300">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">{item.title}</p>
                <p className="text-[11px] text-slate-600 dark:text-zinc-400">{item.sub}</p>
              </div>
            </button>
          );
        })}
      </div>

      {!isAuthed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-500/35 bg-sky-500/10 p-4">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">Manager Session Required to Host, Bid or Matchmake</p>
            <p className="text-xs text-slate-600 dark:text-zinc-300">Sign in or launch a 1-click verified Supabase manager account.</p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/auth" className="rounded-xl border border-slate-900/15 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white">
              Sign In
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

      {/* Mode C Dedicated Matchmaking Launch */}
      {mode === 'matchmaking' && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Random Online Matchmaking Queue</h2>
              <p className="max-w-2xl text-xs text-slate-700 dark:text-zinc-300">
                Server-side allocator matches you into an open public matchmaking lobby with real authenticated users (and fills remaining slots with AI when launched). Duplicate participation is prevented &amp; disconnects automatically reconnect.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(['classic_random', 'present_stars', 'legends_only', 'mixed_universe'] as PoolMode[]).map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPoolMode(pm)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      poolMode === pm
                        ? 'border-emerald-500 bg-emerald-500 text-black'
                        : 'border-slate-900/15 bg-white/80 text-slate-700 dark:border-white/15 dark:bg-black/40 dark:text-zinc-300'
                    }`}
                  >
                    {POOL_MODE_META[pm].label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <ClubCrest club={chosenClubObj} size="md" />
              <button
                type="button"
                onClick={() => setClubPickerMode('mine')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/15 bg-white px-3 py-2.5 text-xs font-bold text-slate-900 hover:border-amber-500 dark:border-white/10 dark:bg-black/70 dark:text-white"
              >
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                {chosenClubObj?.name ?? 'Choose Club'}
              </button>
              <button
                type="button"
                disabled={matching}
                onClick={handleMatchmaking}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 px-5 py-3 text-xs font-extrabold text-black shadow-lg hover:brightness-110 disabled:opacity-50"
              >
                <Shuffle className="h-4 w-4" />
                {matching ? 'Allocating Room...' : 'Find Online Match Now'}
              </button>
            </div>
          </div>
          {error && <p className="mt-3 text-xs text-rose-500">{error}</p>}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Room & Smart Budget Configurator */}
        <form
          onSubmit={handleCreateRoom}
          className="space-y-4 rounded-2xl border border-amber-500/30 bg-white/95 p-5 shadow-sm lg:col-span-6 dark:bg-[#0d111a]/95"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Settings2 className="h-5 w-5 text-amber-600 dark:text-amber-300" />
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {mode === 'friends' ? 'Host Private Friends Room' : 'Configure 10-Club Auction Room'}
              </h2>
            </div>
            <ClubCrest club={chosenClubObj} size="sm" />
          </div>

          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">Room Name</label>
                <input
                  type="text"
                  required
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-black/50 dark:text-white"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">Your Club</label>
                  <button
                    type="button"
                    onClick={() => setClubPickerMode('mine')}
                    className="text-[10px] font-bold text-sky-600 hover:underline dark:text-sky-300"
                  >
                    Browse by Division →
                  </button>
                </div>
                <select
                  value={clubId}
                  onChange={(e) => setClubId(e.target.value)}
                  className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
                >
                  {leagues.map((lg) => {
                    const list = clubsByLeague.get(lg.id) ?? [];
                    if (list.length === 0) return null;
                    return (
                      <optgroup key={lg.id} label={`${lg.name} (${lg.country})`}>
                        {list.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Smart Budget System */}
            <div className="rounded-xl border border-slate-900/10 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35">
              <label className="mb-2 block text-xs font-extrabold text-slate-800 dark:text-amber-300">
                Smart Budget Mode
              </label>
              <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                {[
                  { id: 'preset', label: 'Presets' },
                  { id: 'ai_recommended', label: 'AI Suggested' },
                  { id: 'custom', label: 'Custom' },
                  { id: 'random', label: 'Random' },
                ].map((bm) => (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => setBudgetMode(bm.id as typeof budgetMode)}
                    className={`rounded-lg border py-1.5 font-bold transition ${
                      budgetMode === bm.id
                        ? 'border-amber-500 bg-amber-400 text-black'
                        : 'border-slate-900/10 bg-white text-slate-700 dark:border-white/10 dark:bg-black/40 dark:text-zinc-300'
                    }`}
                  >
                    {bm.label}
                  </button>
                ))}
              </div>

              {budgetMode === 'preset' && (
                <div className="mt-2.5 grid grid-cols-4 gap-2">
                  {[250, 500, 750, 1000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setStartingBudget(val)}
                      className={`rounded-lg border py-1.5 font-mono text-xs font-extrabold ${
                        startingBudget === val
                          ? 'border-sky-500 bg-sky-500/20 text-sky-700 dark:text-sky-200'
                          : 'border-slate-900/10 bg-white text-slate-700 dark:border-white/10 dark:bg-black/40 dark:text-zinc-300'
                      }`}
                    >
                      {formatPrice(val)}
                    </button>
                  ))}
                </div>
              )}

              {budgetMode === 'custom' && (
                <div className="mt-2.5 flex items-center gap-2">
                  <input
                    type="number"
                    min={150}
                    max={5000}
                    value={startingBudget}
                    onChange={(e) => setStartingBudget(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-900/15 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
                  />
                  <span className="shrink-0 font-mono text-xs font-bold text-emerald-600 dark:text-emerald-300">
                    ({formatPrice(startingBudget)})
                  </span>
                </div>
              )}

              {budgetMode === 'ai_recommended' && (
                <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-200">
                  <BrainCircuit className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    AI recommends {formatPrice(aiBudgetSuggestion.recommended, { includeBaseWhenConverted: currency !== 'EUR' })} for {squadSize} squad slots across {poolSize} pool lots.
                  </span>
                </div>
              )}

              {budgetMode === 'random' && (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-500 dark:text-zinc-400">Min ({formatPrice(randomMin)})</label>
                    <input
                      type="number"
                      min={150}
                      max={3000}
                      value={randomMin}
                      onChange={(e) => setRandomMin(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-900/15 bg-white px-2.5 py-1 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 dark:text-zinc-400">Max ({formatPrice(randomMax)})</label>
                    <input
                      type="number"
                      min={200}
                      max={4000}
                      value={randomMax}
                      onChange={(e) => setRandomMax(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-900/15 bg-white px-2.5 py-1 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Rules Grid */}
            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="mb-1 block text-[10px] text-slate-500 dark:text-zinc-400">Squad Size</label>
                <input type="number" min={11} max={25} value={squadSize} onChange={(e) => setSquadSize(Number(e.target.value))} className="w-full rounded-lg border border-slate-900/15 bg-slate-50 px-2 py-1.5 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-slate-500 dark:text-zinc-400">Floor Bid (€M)</label>
                <input type="number" min={1} max={50} value={startingBid} onChange={(e) => setStartingBid(Number(e.target.value))} className="w-full rounded-lg border border-slate-900/15 bg-slate-50 px-2 py-1.5 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-slate-500 dark:text-zinc-400">Min Inc (€M)</label>
                <input type="number" min={1} max={25} value={bidIncrement} onChange={(e) => setBidIncrement(Number(e.target.value))} className="w-full rounded-lg border border-slate-900/15 bg-slate-50 px-2 py-1.5 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-slate-500 dark:text-zinc-400">Timer (s)</label>
                <input type="number" min={10} max={60} value={countdownSeconds} onChange={(e) => setCountdownSeconds(Number(e.target.value))} className="w-full rounded-lg border border-slate-900/15 bg-slate-50 px-2 py-1.5 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white" />
              </div>
            </div>

            {/* AI Difficulty + Pool Filters */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-zinc-300">AI Manager Difficulty</label>
                <select
                  value={aiDifficulty}
                  onChange={(e) => setAiDifficulty(e.target.value as AIDifficulty)}
                  className="w-full rounded-lg border border-slate-900/15 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
                >
                  <option value="casual">Casual AI</option>
                  <option value="standard">Standard Strategists</option>
                  <option value="expert">Expert Bidding AI</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Pool Size ({poolSize} players)</label>
                <input
                  type="range"
                  min={15}
                  max={100}
                  step={5}
                  value={poolSize}
                  onChange={(e) => setPoolSize(Number(e.target.value))}
                  className="mt-2 w-full accent-amber-400"
                />
              </div>
            </div>

            {/* Player Pool Mode & Custom Builder */}
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-slate-900 dark:text-amber-300">
                  Player Auction Pool Mode
                </label>
                <button
                  type="button"
                  onClick={() => setRoundMode(roundMode === 'mixed' ? 'positional_rounds' : 'mixed')}
                  className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                    roundMode === 'positional_rounds'
                      ? 'border-sky-400 bg-sky-500/20 text-sky-700 dark:text-sky-200'
                      : 'border-slate-900/10 bg-white text-slate-600 dark:border-white/10 dark:bg-black/40 dark:text-zinc-300'
                  }`}
                >
                  {roundMode === 'positional_rounds' ? 'Position Rounds: GK→DEF→MID→FWD' : 'Round Order: Mixed'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[11px]">
                {(['legends_only', 'present_stars', 'mixed_universe', 'classic_random', 'custom'] as PoolMode[]).map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPoolMode(pm)}
                    className={`rounded-lg border px-2 py-1.5 font-bold transition ${
                      poolMode === pm
                        ? 'border-amber-500 bg-amber-400 text-black'
                        : 'border-slate-900/10 bg-white text-slate-700 dark:border-white/10 dark:bg-black/40 dark:text-zinc-300'
                    }`}
                  >
                    {POOL_MODE_META[pm].label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">{POOL_MODE_META[poolMode].summary}</p>

              {poolMode === 'mixed_universe' && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-semibold text-slate-600 dark:text-zinc-300">Target Blend:</span>
                  {[50, 30, 70].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setLegendsPct(pct)}
                      className={`rounded-md border px-2 py-0.5 font-bold ${
                        legendsPct === pct
                          ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-200'
                          : 'border-slate-900/10 bg-white text-slate-600 dark:border-white/10 dark:bg-black/40 dark:text-zinc-400'
                      }`}
                    >
                      {pct}% Legends / {100 - pct}% Active
                    </button>
                  ))}
                </div>
              )}

              {poolMode === 'custom' && (
                <div className="space-y-2 rounded-lg border border-slate-900/10 bg-white/80 p-2.5 dark:border-white/10 dark:bg-black/40 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-600 dark:text-zinc-300 mr-1">Positions:</span>
                    {(['GK', 'DEF', 'MID', 'FWD'] as Position[]).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => toggleItem(customPositions, pos, setCustomPositions)}
                        className={`rounded px-2 py-0.5 font-bold border ${
                          customPositions.includes(pos)
                            ? 'border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-900/10 text-slate-600 dark:border-white/10 dark:text-zinc-400'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={customTalentTier}
                      onChange={(e) => setCustomTalentTier(e.target.value as 'all' | 'young' | 'experienced')}
                      className="rounded-lg border border-slate-900/10 bg-slate-50 px-2 py-1 text-[11px] dark:border-white/10 dark:bg-black/60 dark:text-white"
                    >
                      <option value="all">All Ages &amp; Tiers</option>
                      <option value="young">Young Talents (≤25 / b.2001+)</option>
                      <option value="experienced">Experienced Veterans &amp; Legends</option>
                    </select>
                    <select
                      value={customEra}
                      onChange={(e) => setCustomEra(e.target.value as 'all' | 'classic-icon' | 'modern-legend' | 'active')}
                      className="rounded-lg border border-slate-900/10 bg-slate-50 px-2 py-1 text-[11px] dark:border-white/10 dark:bg-black/60 dark:text-white"
                    >
                      <option value="all">All Eras</option>
                      <option value="active">Active Era Only</option>
                      <option value="modern-legend">Modern Legends (2000–2024)</option>
                      <option value="classic-icon">Classic Football Icons (Pre-2000)</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700 dark:text-zinc-300">
                      <input type="checkbox" checked={activeEnabled} onChange={(e) => setActiveEnabled(e.target.checked)} className="accent-amber-400" />
                      Active Players
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700 dark:text-zinc-300">
                      <input type="checkbox" checked={legendaryEnabled} onChange={(e) => setLegendaryEnabled(e.target.checked)} className="accent-amber-400" />
                      Legends
                    </label>
                  </div>
                  {/* Specific Countries */}
                  <div>
                    <span className="font-bold text-slate-600 dark:text-zinc-300 block mb-1">
                      Specific Countries ({customNationalities.length ? customNationalities.join(', ') : 'All'})
                    </span>
                    <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
                      {[
                        'Argentina', 'Brazil', 'England', 'France', 'Germany', 'Italy', 'Spain', 'Portugal',
                        'Netherlands', 'Belgium', 'Croatia', 'Uruguay', 'Norway', 'Egypt', 'Nigeria', 'Japan', 'South Korea', 'India',
                      ].map((nat) => (
                        <button
                          key={nat}
                          type="button"
                          onClick={() => toggleItem(customNationalities, nat, setCustomNationalities)}
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold border ${
                            customNationalities.includes(nat)
                              ? 'border-sky-500 bg-sky-500/20 text-sky-700 dark:text-sky-200'
                              : 'border-slate-900/10 text-slate-600 dark:border-white/10 dark:text-zinc-400'
                          }`}
                        >
                          {nat}
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Specific Clubs */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-bold text-slate-600 dark:text-zinc-300">
                        Specific Player Clubs ({customClubIds.length || 'All'})
                      </span>
                      <input
                        type="text"
                        value={customClubSearch}
                        onChange={(e) => setCustomClubSearch(e.target.value)}
                        placeholder="Filter clubs..."
                        className="w-36 rounded border border-slate-900/15 bg-slate-50 px-2 py-0.5 text-[10px] dark:border-white/10 dark:bg-black/60 dark:text-white"
                      />
                    </div>
                    <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
                      {clubs
                        .filter((c) => {
                          if (customClubIds.includes(c.id)) return true;
                          const q = customClubSearch.trim().toLowerCase();
                          return q ? c.name.toLowerCase().includes(q) || c.country.toLowerCase().includes(q) : true;
                        })
                        .slice(0, 24)
                        .map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => toggleItem(customClubIds, c.id, setCustomClubIds)}
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold border ${
                              customClubIds.includes(c.id)
                                ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                : 'border-slate-900/10 text-slate-600 dark:border-white/10 dark:text-zinc-400'
                            }`}
                          >
                            {c.name}
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Live Pool Preview Summary */}
              {poolPreview && (
                <div className="rounded-lg border border-slate-900/10 bg-white/85 p-2.5 text-[11px] dark:border-white/10 dark:bg-black/50 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
                      {previewLoading ? 'Sampling pool...' : `${poolPreview.eligibleTotal} Eligible · ${poolPreview.selectedCount} Lots Queued`}
                    </span>
                    <span className="font-mono text-[10px] text-slate-600 dark:text-zinc-400">
                      GK:{poolPreview.byPosition.GK} DEF:{poolPreview.byPosition.DEF} MID:{poolPreview.byPosition.MID} FWD:{poolPreview.byPosition.FWD}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-600 dark:text-zinc-400">{poolPreview.explanation}</p>
                  {poolPreview.insufficientTargetNote && (
                    <p className="text-[10px] text-amber-600 dark:text-amber-300 font-semibold">{poolPreview.insufficientTargetNote}</p>
                  )}
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {poolPreview.previewPlayers.slice(0, 10).map((pl) => (
                      <span
                        key={pl.id}
                        className="shrink-0 rounded-md border border-slate-900/10 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200"
                      >
                        {pl.common_name} ({pl.position})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* AI Personalities & Participating Clubs optional filters */}
            <div>
              <p className="mb-1 text-[11px] text-slate-500 dark:text-zinc-400">AI Personalities Pool (empty = all {AI_PERSONALITIES.length})</p>
              <div className="flex flex-wrap gap-1.5">
                {AI_PERSONALITIES.map((p) => {
                  const active = selectedPersonalities.includes(p.name);
                  return (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => toggleItem(selectedPersonalities, p.name, setSelectedPersonalities, 9)}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                        active
                          ? 'border-purple-400 bg-purple-500/20 text-purple-700 dark:text-purple-200'
                          : 'border-slate-900/10 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-black/30 dark:text-zinc-400'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Competition Pool Filter ({selectedLeagues.length || `All ${leagues.length}`})
                </p>
                <input
                  type="text"
                  value={leagueSearch}
                  onChange={(e) => setLeagueSearch(e.target.value)}
                  placeholder="Search 49 leagues..."
                  className="w-36 rounded border border-slate-900/15 bg-slate-50 px-2 py-0.5 text-[10px] dark:border-white/10 dark:bg-black/60 dark:text-white"
                />
              </div>
              <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                {leagues
                  .filter((l) => {
                    if (selectedLeagues.includes(l.id)) return true;
                    const q = leagueSearch.trim().toLowerCase();
                    return q ? l.name.toLowerCase().includes(q) || l.country.toLowerCase().includes(q) : true;
                  })
                  .map((l) => {
                    const active = selectedLeagues.includes(l.id);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => toggleItem(selectedLeagues, l.id, setSelectedLeagues)}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                          active
                            ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-200'
                            : 'border-slate-900/10 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-black/30 dark:text-zinc-400'
                        }`}
                      >
                        {l.name}
                      </button>
                    );
                  })}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Participating AI Clubs ({selectedClubs.length}/9 selected; auto-filled if fewer)
                </p>
                <button
                  type="button"
                  onClick={() => setClubPickerMode('ai')}
                  className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300"
                >
                  <Trophy className="h-3 w-3" /> Pick by Division ({clubs.length})
                </button>
              </div>
              <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto rounded-lg border border-slate-900/10 p-1.5 dark:border-white/10">
                {(selectedClubs.length > 0
                  ? clubs.filter((c) => selectedClubs.includes(c.id))
                  : clubs.slice(0, 24)
                ).map((c) => {
                  const active = selectedClubs.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleItem(selectedClubs, c.id, setSelectedClubs, 9)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold ${
                        active
                          ? 'bg-sky-500/25 text-sky-800 dark:text-sky-200'
                          : 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-zinc-400'
                      }`}
                    >
                      {c.short_name} · {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {error && <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-500">{error}</p>}

          <button
            type="submit"
            disabled={creating}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 py-3 text-xs font-extrabold text-black shadow-lg transition hover:brightness-110 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {creating ? 'Creating 10-Club Room...' : mode === 'friends' ? 'Create Private Friends Room' : 'Launch 10-Club Auction Room'}
          </button>
        </form>

        {/* Active Public Rooms */}
        <div className="space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Open &amp; Active Rooms</h2>
            <span className="text-xs text-slate-500 dark:text-zinc-400">{rooms.length} visible</span>
          </div>
          {rooms.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-900/15 bg-white/50 p-10 text-center text-xs text-slate-500 dark:border-white/15 dark:bg-black/30 dark:text-zinc-400">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-amber-400" />
              No active rooms yet. Create one on the left or click Find Online Match!
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {rooms.map((r) => (
                <Link
                  key={r.id}
                  href={`/auction/${r.room_code}`}
                  className="group rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm transition hover:border-amber-500/50 dark:border-white/10 dark:bg-[#0d111a]/90"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-700 dark:text-amber-300">
                      {r.visibility === 'private' ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                      {r.room_code}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        r.status === 'live'
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : r.status === 'completed'
                            ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                            : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <p className="mt-2.5 truncate text-base font-extrabold text-slate-900 group-hover:text-amber-600 dark:text-white dark:group-hover:text-amber-200">
                    {r.name}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-sky-500" /> {r.human_count} Human
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Bot className="h-3.5 w-3.5 text-purple-500" /> {r.ai_count} AI
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-zinc-300">
                      {r.mode?.toUpperCase() ?? 'AI'} · {formatPrice(r.config?.starting_budget ?? 750)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* EA FC / eFootball Division Club Choice Modal */}
      {clubPickerMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6">
          <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-amber-500/35 bg-white p-4 shadow-2xl dark:bg-[#090d16]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {clubPickerMode === 'mine'
                    ? 'Select Your Club — World Divisions'
                    : `Select Participating AI Clubs (${selectedClubs.length}/9)`}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Choose any division and verified club crest across {leagues.length} leagues &amp; {clubs.length} clubs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClubPickerMode(null)}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-black"
              >
                <X className="h-3.5 w-3.5" /> Done
              </button>
            </div>

            <DivisionClubPicker
              clubs={clubs}
              leagues={leagues}
              multiSelect={clubPickerMode === 'ai'}
              maxSelect={clubPickerMode === 'ai' ? 9 : undefined}
              selectedClubId={clubId}
              selectedClubIds={selectedClubs}
              onSelectClub={(c) => {
                setClubId(c.id);
                setClubPickerMode(null);
              }}
              onToggleClub={(c) => toggleItem(selectedClubs, c.id, setSelectedClubs, 9)}
              compact
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function AuctionLobbyPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-zinc-400">Loading Auction Arena...</div>}>
      <AuctionLobbyContent />
    </Suspense>
  );
}

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Award,
  Calendar,
  Clock,
  Filter,
  Globe,
  Languages,
  MapPin,
  Radio,
  Search,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useThemeArt } from '@/components/ThemeArtProvider';
import { GLOBAL_REGIONS, SUPPORTED_LANGUAGES } from '@/lib/i18n';
import type { AuctionEventRecord, CommunityFeedItem, SupportedLanguage } from '@/types/football';

interface NetworkRoom {
  id: string;
  room_code: string;
  name: string;
  visibility: string;
  mode: string;
  ai_difficulty: string;
  status: string;
  region?: string;
  language?: string;
  is_featured?: boolean;
  scheduled_at?: string | null;
  player_queue?: string[];
  config?: { pool_mode?: string; starting_budget?: number; squad_size?: number };
  created_at: string;
}

interface CountryCommunity {
  country: string;
  region: string;
  code: string;
  leagues: string[];
  language: string;
  club_count: number;
  manager_count: number;
  featured_clubs: { id: string; name: string; short_name: string; logo_url: string | null }[];
}

interface DirectoryManager {
  id: string;
  username: string;
  display_name: string;
  country: string;
  bio: string;
  reputation_points: number;
  manager_level: number;
  achievements: string[];
  stats: { auctions_played?: number; players_signed?: number; total_spent?: number };
  club_identity: { custom_name: string; primary_color: string; secondary_color: string; accent_color: string; motto?: string } | null;
}

interface LeaderboardEntry {
  user_id: string;
  display_name: string;
  country: string;
  club_name: string;
  best_squad_index: number;
  auction_wins: number;
  players_signed: number;
  budget_efficiency: number;
  auctions_played: number;
  achievements_count: number;
  legends_collected: number;
  reputation_points: number;
}

type LeaderboardTab =
  | 'best_squad_building'
  | 'most_successful_auctions'
  | 'best_budget_management'
  | 'most_active_managers'
  | 'community_achievements'
  | 'legendary_collection';

const LEADERBOARD_META: { key: LeaderboardTab; label: string; metricLabel: (r: LeaderboardEntry) => string }[] = [
  { key: 'best_squad_building', label: 'Best Squad Building', metricLabel: (r) => `${r.best_squad_index.toFixed(1)} idx · ${r.players_signed} signed` },
  { key: 'most_successful_auctions', label: 'Most Successful Auctions', metricLabel: (r) => `${r.auction_wins} #1 wins · ${r.players_signed} signed` },
  { key: 'best_budget_management', label: 'Best Budget Management', metricLabel: (r) => `${r.budget_efficiency}% efficiency` },
  { key: 'most_active_managers', label: 'Most Active Managers', metricLabel: (r) => `${r.auctions_played} auctions · ${r.reputation_points} rep` },
  { key: 'community_achievements', label: 'Community Achievements', metricLabel: (r) => `${r.achievements_count} badges` },
  { key: 'legendary_collection', label: 'Legendary Collection', metricLabel: (r) => `${r.legends_collected} icons & legends` },
];

export default function GlobalNetworkPage() {
  const router = useRouter();
  const { t, language, setLanguage, region, setRegion, timeZone, formatLocalTime, formatPrice } = useThemeArt();

  const [tab, setTab] = useState<'rooms' | 'events' | 'countries' | 'managers' | 'leaderboards' | 'feed'>('rooms');
  const [filterRegion, setFilterRegion] = useState<string>(region === 'Global' ? 'All' : region);
  const [filterLanguage, setFilterLanguage] = useState<string>('all');
  const [searchQ, setSearchQ] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [leaderboardKey, setLeaderboardKey] = useState<LeaderboardTab>('best_squad_building');
  const [loading, setLoading] = useState(true);
  const [launchingEventId, setLaunchingEventId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [data, setData] = useState<{
    rooms: {
      featured: NetworkRoom[];
      public_rooms: NetworkRoom[];
      private_rooms: NetworkRoom[];
      completed_rooms: NetworkRoom[];
    };
    events: AuctionEventRecord[];
    countryCommunities: CountryCommunity[];
    managers: DirectoryManager[];
    leaderboards: Record<LeaderboardTab, LeaderboardEntry[]>;
    feed: CommunityFeedItem[];
    serverTime: string;
  } | null>(null);

  const loadNetwork = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filterRegion && filterRegion !== 'All') qs.set('region', filterRegion);
      if (filterLanguage && filterLanguage !== 'all') qs.set('language', filterLanguage);
      if (selectedCountry) qs.set('country', selectedCountry);
      if (searchQ.trim()) qs.set('q', searchQ.trim());
      const res = await fetch(`/api/network?${qs.toString()}`);
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [filterRegion, filterLanguage, selectedCountry, searchQ]);

  useEffect(() => {
    loadNetwork();
  }, [loadNetwork]);

  async function launchEventRoom(ev: AuctionEventRecord) {
    setLaunchingEventId(ev.id);
    setNotice(null);
    try {
      const clubsRes = await fetch('/api/clubs');
      const clubsData = await clubsRes.json();
      const firstClubId = clubsData?.clubs?.[0]?.id ?? 'real-madrid';
      const rules = (ev.rules ?? {}) as Record<string, unknown>;
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `${ev.title} Room`,
          visibility: 'public',
          mode: 'ai',
          ai_difficulty: 'standard',
          club_id: firstClubId,
          event_id: ev.id,
          region: ev.region ?? 'Global',
          language: (ev.language as SupportedLanguage) ?? language,
          is_featured: true,
          config: {
            pool_mode: ev.theme_pool_mode,
            starting_budget: Number(rules.starting_budget ?? 750),
            squad_size: Number(rules.squad_size ?? 15),
            round_mode: rules.round_mode === 'positional_rounds' ? 'positional_rounds' : 'mixed',
            pool_mix:
              ev.theme_pool_mode === 'mixed_universe'
                ? { legends_pct: Number(rules.legend_ratio ?? 50), active_pct: 100 - Number(rules.legend_ratio ?? 50) }
                : undefined,
            custom_pool:
              ev.theme_pool_mode === 'custom'
                ? {
                    league_ids: Array.isArray(rules.leagues) ? rules.leagues : [],
                    nationalities: Array.isArray(rules.countries) ? rules.countries : [],
                    talent_tier: rules.ageBand === 'u23' ? 'young' : 'all',
                    include_legends: rules.era !== 'active',
                    include_active: rules.era !== 'legend',
                  }
                : undefined,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice(json.error ?? 'Sign in first on Profile to launch a themed event room.');
        return;
      }
      router.push(`/auction/${json.room.room_code}`);
    } finally {
      setLaunchingEventId(null);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Hero Header */}
        <section className="rounded-3xl border border-amber-500/25 bg-gradient-to-br from-slate-900 via-[#0d1424] to-[#0a1a16] p-6 text-white shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                <Globe className="h-3.5 w-3.5" /> {t('hero.badge')}
              </span>
              <h1 className="mt-2.5 text-2xl font-black tracking-tight sm:text-3xl">{t('network.title')}</h1>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-300 sm:text-sm">{t('network.subtitle')}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-black/40 p-3 text-xs">
              <div className="flex items-center gap-1.5 text-zinc-300">
                <Clock className="h-3.5 w-3.5 text-amber-400" />
                <span>Local Zone: <strong className="text-white">{timeZone}</strong></span>
              </div>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                aria-label="Interface Language"
                className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-slate-900 text-white">
                    {l.nativeLabel} ({l.label})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Regional & Search Bar */}
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search rooms, event titles, managers, clubs, or countries..."
                className="w-full rounded-xl border border-white/15 bg-black/50 py-2 pl-9 pr-3 text-xs text-white placeholder:text-zinc-400 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/50 px-3 py-1.5">
              <Filter className="h-3.5 w-3.5 text-amber-400" />
              <select
                value={filterRegion}
                onChange={(e) => {
                  setFilterRegion(e.target.value);
                  if (e.target.value !== 'All') setRegion(e.target.value as typeof region);
                }}
                aria-label="Filter by region"
                className="w-full bg-transparent text-xs font-semibold text-white focus:outline-none"
              >
                <option value="All" className="bg-slate-900">All Global Regions</option>
                {GLOBAL_REGIONS.filter((r) => r !== 'Global').map((r) => (
                  <option key={r} value={r} className="bg-slate-900">{r}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/50 px-3 py-1.5">
              <Languages className="h-3.5 w-3.5 text-sky-400" />
              <select
                value={filterLanguage}
                onChange={(e) => setFilterLanguage(e.target.value)}
                aria-label="Filter by room language"
                className="w-full bg-transparent text-xs font-semibold text-white focus:outline-none"
              >
                <option value="all" className="bg-slate-900">All Languages</option>
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-slate-900">{l.label}</option>
                ))}
              </select>
            </div>
          </div>

          {notice && (
            <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200">
              {notice}
            </div>
          )}
        </section>

        {/* Sub-Navigation */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'rooms', label: 'Auction Network', icon: Radio },
            { id: 'events', label: 'Events & Calendar', icon: Calendar },
            { id: 'countries', label: 'Country Communities', icon: MapPin },
            { id: 'managers', label: 'Manager Directory', icon: Users },
            { id: 'leaderboards', label: 'Global Leaderboards', icon: Trophy },
            { id: 'feed', label: 'Global Activity', icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  tab === item.id
                    ? 'bg-amber-400 text-black shadow-md'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-[#0d111a] dark:text-zinc-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {loading && !data ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-white/10 dark:bg-[#0d111a] dark:text-zinc-400">
            Synchronizing Global Football Network...
          </div>
        ) : data && (
          <>
            {/* 1. GLOBAL AUCTION NETWORK */}
            {tab === 'rooms' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-black text-slate-900 dark:text-white">Featured &amp; Live Global Rooms</h2>
                  <Link href="/auction" className="rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-extrabold text-black">
                    + Host New Auction Room
                  </Link>
                </div>

                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {[...data.rooms.featured, ...data.rooms.public_rooms]
                    .filter((r, idx, arr) => arr.findIndex((x) => x.id === r.id) === idx)
                    .slice(0, 12)
                    .map((rm) => (
                      <div key={rm.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-700 dark:text-amber-300">
                                #{rm.room_code}
                              </span>
                              <span className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:border-white/10 dark:text-zinc-300">
                                {rm.status}
                              </span>
                            </div>
                            <h3 className="mt-1.5 text-sm font-black text-slate-900 dark:text-white">{rm.name}</h3>
                          </div>
                          <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                            {rm.region || 'Global'} · {(rm.language || 'en').toUpperCase()}
                          </span>
                        </div>
                        <p className="mt-2 text-[11px] text-slate-500 dark:text-zinc-400">
                          Mode: <strong className="uppercase">{rm.mode}</strong> · Pool: <strong>{rm.config?.pool_mode ?? 'classic_random'}</strong> · Budget:{' '}
                          <strong>{formatPrice(rm.config?.starting_budget ?? 750)}</strong>
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          Created: {formatLocalTime(rm.scheduled_at ?? rm.created_at)}
                        </p>
                        <div className="mt-3 flex items-center gap-2">
                          <Link
                            href={`/auction/${rm.room_code}`}
                            className="flex-1 rounded-xl bg-amber-400 py-2 text-center text-xs font-extrabold text-black"
                          >
                            Enter Room
                          </Link>
                          <Link
                            href={`/auction/${rm.room_code}?spectate=1`}
                            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 dark:border-white/10 dark:text-zinc-200"
                          >
                            Spectate
                          </Link>
                        </div>
                      </div>
                    ))}
                </div>

                {data.rooms.private_rooms.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-sm font-bold text-slate-700 dark:text-zinc-300">Your Private Rooms</h3>
                    <div className="grid gap-3 md:grid-cols-3">
                      {data.rooms.private_rooms.map((rm) => (
                        <Link
                          key={rm.id}
                          href={`/auction/${rm.room_code}`}
                          className="rounded-xl border border-purple-500/30 bg-purple-500/5 p-3.5 text-xs hover:border-purple-400"
                        >
                          <div className="flex justify-between font-bold text-purple-700 dark:text-purple-300">
                            <span>#{rm.room_code}</span>
                            <span>{rm.status.toUpperCase()}</span>
                          </div>
                          <p className="mt-1 font-black text-slate-900 dark:text-white">{rm.name}</p>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {data.rooms.completed_rooms.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-sm font-bold text-slate-700 dark:text-zinc-300">Recently Completed Auctions</h3>
                    <div className="grid gap-3 md:grid-cols-3">
                      {data.rooms.completed_rooms.map((rm) => (
                        <Link
                          key={rm.id}
                          href={`/rankings?room=${rm.room_code}`}
                          className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs dark:border-white/10 dark:bg-[#0d111a]"
                        >
                          <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-300">
                            <span>#{rm.room_code}</span>
                            <span>Completed</span>
                          </div>
                          <p className="mt-1 font-black text-slate-900 dark:text-white">{rm.name}</p>
                          <p className="mt-1 text-[10px] text-slate-400">View Results &amp; Club Rankings →</p>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 5 & 10. GLOBAL AUCTION EVENTS + CALENDAR */}
            {tab === 'events' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-black text-slate-900 dark:text-white">Global Auction Events &amp; Calendar</h2>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">All event start times shown in your time zone ({timeZone}).</p>
                  </div>
                  <Link href="/community" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold dark:border-white/10 dark:bg-[#0d111a]">
                    Create Custom Event →
                  </Link>
                </div>

                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {data.events.map((ev) => (
                    <div key={ev.id} className="flex flex-col justify-between rounded-2xl border border-amber-500/25 bg-white p-4 shadow-sm dark:border-amber-500/20 dark:bg-[#0d111a]">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                            ev.status === 'active'
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                          }`}>
                            {ev.status === 'active' ? 'LIVE EVENT' : 'SCHEDULED'}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500 dark:text-zinc-400">
                            {ev.region || 'Global'} · {ev.max_rounds} Rounds
                          </span>
                        </div>
                        <h3 className="mt-2.5 text-sm font-black text-slate-900 dark:text-white">{ev.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">{ev.description}</p>
                        <div className="mt-3 space-y-1 rounded-xl bg-slate-50 p-2.5 text-[11px] dark:bg-black/40">
                          <p className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
                            <Calendar className="h-3.5 w-3.5 text-amber-500" />
                            <span>Starts: <strong>{formatLocalTime(ev.starts_at)}</strong></span>
                          </p>
                          <p className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
                            <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                            <span>Pool Mode: <strong>{ev.theme_pool_mode}</strong></span>
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={launchingEventId === ev.id}
                        onClick={() => launchEventRoom(ev)}
                        className="mt-4 w-full rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 py-2 text-xs font-extrabold text-black transition hover:brightness-95 disabled:opacity-60"
                      >
                        {launchingEventId === ev.id ? 'Creating Event Room...' : 'Launch Event Auction Room'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 2. COUNTRY-BASED FOOTBALL COMMUNITIES */}
            {tab === 'countries' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-black text-slate-900 dark:text-white">Country Football Communities</h2>
                  {selectedCountry && (
                    <button
                      type="button"
                      onClick={() => setSelectedCountry('')}
                      className="rounded-lg bg-slate-200 px-2.5 py-1 text-xs font-bold text-slate-800 dark:bg-white/10 dark:text-white"
                    >
                      Clear Country: {selectedCountry} ×
                    </button>
                  )}
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {data.countryCommunities.map((cc) => (
                    <div key={cc.country} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-300">{cc.region}</span>
                          <h3 className="text-base font-black text-slate-900 dark:text-white">{cc.country}</h3>
                        </div>
                        <span className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-black dark:border-white/10">{cc.code}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                        Leagues: <strong>{cc.leagues.join(', ')}</strong>
                      </p>
                      <div className="mt-3 flex gap-3 text-xs">
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-bold dark:bg-white/5">{cc.club_count} Clubs</span>
                        <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300">
                          {cc.manager_count} Managers
                        </span>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Link
                          href={`/players?nationality=${encodeURIComponent(cc.country)}`}
                          className="flex-1 rounded-xl border border-slate-200 py-1.5 text-center text-[11px] font-bold text-slate-700 dark:border-white/10 dark:text-zinc-200"
                        >
                          Players
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCountry(cc.country);
                            setTab('managers');
                          }}
                          className="flex-1 rounded-xl bg-amber-400 py-1.5 text-center text-[11px] font-extrabold text-black"
                        >
                          Managers
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 3. GLOBAL MANAGER DIRECTORY */}
            {tab === 'managers' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    Public Manager Directory {selectedCountry ? `· ${selectedCountry}` : ''}
                  </h2>
                  <span className="text-xs text-slate-500 dark:text-zinc-400">{data.managers.length} public manager(s)</span>
                </div>
                {data.managers.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-white/15">
                    No public managers match the current country or search filter.
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {data.managers.map((m) => (
                      <div key={m.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-black text-slate-900 dark:text-white">{m.display_name}</h3>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400">@{m.username} · {m.country}</p>
                          </div>
                          <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-700 dark:text-amber-300">
                            Lv.{m.manager_level} · {m.reputation_points} Rep
                          </span>
                        </div>
                        <p className="mt-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          {m.club_identity?.custom_name ?? 'Independent Football Club'}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 dark:text-zinc-400">
                          {m.bio || m.club_identity?.motto || 'Competing in Football Universe global auctions.'}
                        </p>
                        <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                          <span>{m.stats?.players_signed ?? 0} signed · {m.achievements.length} badges</span>
                          <Link href={`/club/share/${m.id}`} className="font-extrabold text-amber-600 hover:underline dark:text-amber-300">
                            View Club →
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 4. 6 ZERO-OVR GLOBAL LEADERBOARDS */}
            {tab === 'leaderboards' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-black text-slate-900 dark:text-white">Global Leaderboards (Zero OVR)</h2>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Rankings strictly use verified auction outcomes, positional balance, budget efficiency, and achievements — never synthetic OVR.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {LEADERBOARD_META.map((lb) => (
                    <button
                      key={lb.key}
                      type="button"
                      onClick={() => setLeaderboardKey(lb.key)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        leaderboardKey === lb.key
                          ? 'bg-emerald-500 text-black'
                          : 'border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-[#0d111a] dark:text-zinc-300'
                      }`}
                    >
                      {lb.label}
                    </button>
                  ))}
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0d111a]">
                  {(data.leaderboards[leaderboardKey] ?? []).map((row, idx) => {
                    const meta = LEADERBOARD_META.find((m) => m.key === leaderboardKey)!;
                    return (
                      <div
                        key={row.user_id}
                        className="flex items-center justify-between border-b border-slate-100 px-4 py-3 text-xs last:border-b-0 dark:border-white/5"
                      >
                        <div className="flex items-center gap-3">
                          <span className={`flex h-7 w-7 items-center justify-center rounded-full font-black ${
                            idx === 0 ? 'bg-amber-400 text-black' : idx === 1 ? 'bg-slate-300 text-black' : idx === 2 ? 'bg-amber-700 text-white' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-zinc-300'
                          }`}>
                            {idx + 1}
                          </span>
                          <div>
                            <Link href={`/club/share/${row.user_id}`} className="font-black text-slate-900 hover:underline dark:text-white">
                              {row.display_name}
                            </Link>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {row.club_name} · {row.country}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-slate-800 dark:bg-white/10 dark:text-amber-300">
                          <Award className="h-3.5 w-3.5" />
                          {meta.metricLabel(row)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 9. GLOBAL ACTIVITY FEED */}
            {tab === 'feed' && (
              <div className="space-y-3">
                <h2 className="text-base font-black text-slate-900 dark:text-white">Global Public Activity Feed</h2>
                {data.feed.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-white/15">
                    Public club announcements, confirmed signings, and milestones will appear here.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {data.feed.map((item) => (
                      <div key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#0d111a]">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                          <span className="font-extrabold uppercase text-amber-600 dark:text-amber-300">
                            {item.club_name} · {item.event_type}
                          </span>
                          <span>{formatLocalTime(item.created_at)}</span>
                        </div>
                        <h3 className="mt-1 text-sm font-black text-slate-900 dark:text-white">{item.title}</h3>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-300">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

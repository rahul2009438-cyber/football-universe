'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BrainCircuit,
  Calendar,
  Compass,
  Gavel,
  Globe,
  LayoutGrid,
  Radio,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
  Vault,
} from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { PlayerCard } from '@/components/PlayerCard';
import { useThemeArt } from '@/components/ThemeArtProvider';
import type { AuctionEventRecord, Club, CommunityFeedItem, Player } from '@/types/football';

interface HomeRoomItem {
  id: string;
  room_code: string;
  name: string;
  mode: string;
  status: string;
  region?: string;
  created_at: string;
}

const ALL_PANELS = [
  { id: 'my_club', label: 'My Club & Onboarding' },
  { id: 'featured_auctions', label: 'Featured Auctions' },
  { id: 'discover_players', label: 'Discover Players' },
  { id: 'global_events', label: 'Global Events' },
  { id: 'community', label: 'Community Showcase' },
  { id: 'ai_scout', label: 'AI Scout' },
  { id: 'recent_activity', label: 'Recent Activity' },
];

export function HomeDashboardClient({
  stats,
  legends,
  activeStars,
  featuredClubs,
  rooms,
  events,
  feed,
}: {
  stats: { totalPlayers: number; activePlayers: number; retiredPlayers: number; totalClubs: number; totalLeagues: number };
  legends: Player[];
  activeStars: Player[];
  featuredClubs: Club[];
  rooms: HomeRoomItem[];
  events: AuctionEventRecord[];
  feed: CommunityFeedItem[];
}) {
  const { t, dashboardPanels, setDashboardPanels, formatLocalTime } = useThemeArt();
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const show = (key: string) => dashboardPanels.includes(key);

  return (
    <div className="space-y-8">
      {/* Global 5.0 Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-br from-slate-900 via-[#0d1424] to-[#0a1b16] p-6 text-white shadow-2xl sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3.5 w-3.5" /> {t('hero.badge')}
            </span>
            <h1 className="text-2xl font-black tracking-tight sm:text-4xl">{t('hero.title')}</h1>
            <p className="text-xs leading-relaxed text-zinc-300 sm:text-sm">
              {stats.totalPlayers} verified active pros &amp; legends across {stats.totalClubs} clubs and {stats.totalLeagues} divisions.
              Compete in 10-club live auctions, build owned-only tactical squads, and showcase your global club — strictly Zero OVR.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Link
                href="/auction"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-5 py-2.5 text-xs font-extrabold text-black shadow-lg hover:brightness-95"
              >
                <Gavel className="h-4 w-4" /> {t('hero.cta_auction')}
              </Link>
              <Link
                href="/network"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
              >
                <Globe className="h-4 w-4" /> {t('hero.cta_network')}
              </Link>
              <Link
                href="/ai-manager"
                className="inline-flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
              >
                <BrainCircuit className="h-4 w-4" /> {t('hero.cta_scout')}
              </Link>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => setCustomizeOpen((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-amber-300" /> Customize Dashboard
            </button>
            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-xl border border-white/10 bg-black/40 px-3 py-2">
                <strong className="block text-base font-black text-amber-300">{stats.totalPlayers}</strong>
                <span className="text-zinc-400">Players</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/40 px-3 py-2">
                <strong className="block text-base font-black text-emerald-300">{stats.totalClubs}</strong>
                <span className="text-zinc-400">Clubs</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/40 px-3 py-2">
                <strong className="block text-base font-black text-sky-300">{stats.totalLeagues}</strong>
                <span className="text-zinc-400">Leagues</span>
              </div>
            </div>
          </div>
        </div>

        {customizeOpen && (
          <div className="mt-4 rounded-2xl border border-amber-400/30 bg-black/55 p-3.5">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Select Visible Home Dashboard Panels
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_PANELS.map((p) => {
                const active = show(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      const next = active ? dashboardPanels.filter((x) => x !== p.id) : [...dashboardPanels, p.id];
                      if (next.length > 0) setDashboardPanels(next);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      active ? 'bg-amber-400 text-black' : 'border border-white/15 bg-white/5 text-zinc-300'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* #58 New Manager Onboarding & #51 My Club Shortcut */}
      {show('my_club') && (
        <section className="grid gap-4 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a] lg:col-span-7">
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
              <Shield className="h-4 w-4 text-amber-500" /> Manager Onboarding &amp; Club Workflow
            </h2>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-4">
              {[
                { step: '1. Club Studio', desc: 'Brand crest, stadium & 3 kits', href: '/club' },
                { step: '2. Live Auction', desc: 'Draft in Legends, Stars or Mixed', href: '/auction' },
                { step: '3. Club Vault', desc: 'Inspect owned transfers & FX', href: '/vault' },
                { step: '4. Squad Builder', desc: 'Arrange XI & AI chemistry', href: '/squad' },
              ].map((s) => (
                <Link
                  key={s.step}
                  href={s.href}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs transition hover:border-amber-400 dark:border-white/10 dark:bg-black/40"
                >
                  <p className="font-black text-slate-900 dark:text-white">{s.step}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">{s.desc}</p>
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a] lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900 dark:text-white">Featured World Clubs</h2>
              <Link href="/club" className="text-xs font-bold text-amber-600 hover:underline dark:text-amber-300">
                Open Club Studio →
              </Link>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {featuredClubs.slice(0, 6).map((c) => (
                <Link
                  key={c.id}
                  href={`/club?club=${c.id}`}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 text-[11px] font-bold hover:border-sky-400 dark:border-white/10 dark:bg-black/40"
                >
                  <ClubCrest club={c} size="xs" />
                  <span className="truncate text-slate-900 dark:text-white">{c.short_name}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Featured Auctions + Global Events */}
      {(show('featured_auctions') || show('global_events')) && (
        <section className="grid gap-6 lg:grid-cols-2">
          {show('featured_auctions') && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                  <Radio className="h-4 w-4 text-emerald-500" /> Featured &amp; Active Auction Rooms
                </h2>
                <Link href="/network" className="text-xs font-bold text-amber-600 hover:underline dark:text-amber-300">
                  Global Network →
                </Link>
              </div>
              {rooms.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-white/15">
                  No active public rooms right now — <Link href="/auction" className="font-bold text-amber-500 underline">Host one</Link>!
                </p>
              ) : (
                <div className="space-y-2">
                  {rooms.slice(0, 4).map((r) => (
                    <Link
                      key={r.id}
                      href={`/auction/${r.room_code}`}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs hover:border-amber-400 dark:border-white/10 dark:bg-black/40"
                    >
                      <div>
                        <span className="font-black text-amber-600 dark:text-amber-300">#{r.room_code}</span>{' '}
                        <strong className="text-slate-900 dark:text-white">{r.name}</strong>
                      </div>
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                        {r.status} · {r.region || 'Global'}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {show('global_events') && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                  <Calendar className="h-4 w-4 text-sky-500" /> Global Auction Events
                </h2>
                <Link href="/network" className="text-xs font-bold text-sky-600 hover:underline dark:text-sky-300">
                  Event Calendar →
                </Link>
              </div>
              <div className="space-y-2">
                {events.slice(0, 4).map((ev) => (
                  <Link
                    key={ev.id}
                    href="/network"
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs hover:border-sky-400 dark:border-white/10 dark:bg-black/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900 dark:text-white">{ev.title}</p>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">{formatLocalTime(ev.starts_at)}</p>
                    </div>
                    <span className="shrink-0 rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300">
                      {ev.status}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Discover Players: Legends + Present Stars */}
      {show('discover_players') && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
              <Compass className="h-5 w-5 text-amber-500" /> Player Discovery — Legends &amp; Present Stars (Zero OVR)
            </h2>
            <div className="flex gap-2 text-xs">
              <Link href="/discover" className="font-bold text-amber-600 hover:underline dark:text-amber-300">
                Discovery Center →
              </Link>
              <Link href="/players" className="font-bold text-sky-600 hover:underline dark:text-sky-300">
                Full Gallery →
              </Link>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[...legends.slice(0, 4), ...activeStars.slice(0, 4)].map((p) => (
              <PlayerCard key={p.id} player={p} compact />
            ))}
          </div>
        </section>
      )}

      {/* Community + AI Scout + Recent Activity */}
      {(show('community') || show('ai_scout') || show('recent_activity')) && (
        <section className="grid gap-5 lg:grid-cols-3">
          {show('ai_scout') && (
            <div className="rounded-2xl border border-purple-500/30 bg-white p-5 shadow-sm dark:bg-[#0d111a]">
              <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                <BrainCircuit className="h-4 w-4 text-purple-500" /> AI Football Scout
              </h2>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-zinc-300">
                Ask natural-language questions (&ldquo;Find active left wingers under my remaining budget&rdquo;) or architect your XI strictly from owned players.
              </p>
              <Link
                href="/ai-manager"
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-purple-500 px-3.5 py-2 text-xs font-extrabold text-white"
              >
                Open AI Scout &amp; Architect →
              </Link>
            </div>
          )}

          {show('community') && (
            <div className="rounded-2xl border border-amber-500/30 bg-white p-5 shadow-sm dark:bg-[#0d111a]">
              <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                <Trophy className="h-4 w-4 text-amber-500" /> Community, Friends &amp; Challenges
              </h2>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-zinc-300">
                Connect with public managers, launch squad-building challenges, inspect Club Vaults, and climb Zero-OVR Leaderboards.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/community" className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-black">
                  Community Hub →
                </Link>
                <Link href="/vault" className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold dark:border-white/10">
                  <Vault className="h-3.5 w-3.5" /> Vault
                </Link>
              </div>
            </div>
          )}

          {show('recent_activity') && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
              <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                <Activity className="h-4 w-4 text-sky-500" /> Recent Platform Activity
              </h2>
              <div className="mt-2.5 space-y-1.5 text-xs">
                {feed.slice(0, 3).map((item) => (
                  <div key={item.id} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-black/40">
                    <p className="truncate font-bold text-slate-900 dark:text-white">{item.title}</p>
                    <p className="truncate text-[10px] text-slate-500 dark:text-zinc-400">{item.club_name}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

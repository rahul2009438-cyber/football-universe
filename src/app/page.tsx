import Link from 'next/link';
import { ArrowRight, BrainCircuit, Gavel, Globe2, LayoutGrid, Shield, Sparkles, Trophy, Users } from 'lucide-react';
import { PlayerCard } from '@/components/PlayerCard';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Player } from '@/types/football';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const admin = createAdminClient();
  const [
    { count: playerCount },
    { count: clubCount },
    { count: leagueCount },
    { data: featuredPlayers },
    { data: recentRooms },
  ] = await Promise.all([
    admin.from('players').select('*', { count: 'exact', head: true }),
    admin.from('clubs').select('*', { count: 'exact', head: true }),
    admin.from('leagues').select('*', { count: 'exact', head: true }),
    admin
      .from('players')
      .select('*')
      .in('card_category', ['Icon', 'Gold Elite', 'Special Edition'])
      .order('base_auction_value', { ascending: false })
      .limit(4),
    admin
      .from('auction_rooms')
      .select('id, room_code, name, status, visibility, created_at')
      .eq('visibility', 'public')
      .order('created_at', { ascending: false })
      .limit(4),
  ]);

  return (
    <div className="space-y-10">
      {/* Cinematic Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-400/25 bg-gradient-to-br from-[#101521] via-[#0b0f17] to-[#080a0f] p-6 shadow-2xl sm:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-amber-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />

        <div className="relative grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              No OVR Ratings · Pure Tactical Football Strategy
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl">
              Command Your Club.{' '}
              <span className="bg-gradient-to-r from-amber-300 via-yellow-200 to-sky-300 bg-clip-text text-transparent">
                Outbid the World.
              </span>
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              Select an iconic world football club, enter real-time 10-manager multiplayer player auctions against
              friends and strategic AI gaffers, draft active stars &amp; retired legends, and unlock explainable AI
              tactical diagnostics.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/auction"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-5 py-3 text-sm font-extrabold text-black shadow-[0_0_24px_-4px_rgba(212,175,55,0.65)] transition hover:brightness-110"
              >
                <Gavel className="h-4 w-4" />
                Enter Live Auction Arena
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/club"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10"
              >
                <Shield className="h-4 w-4 text-sky-300" />
                Select &amp; Customize Club
              </Link>
              <Link
                href="/players"
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm font-semibold text-zinc-200 transition hover:bg-white/10"
              >
                <Users className="h-4 w-4 text-emerald-300" />
                Explore Global Database
              </Link>
            </div>
          </div>

          {/* Live Universe Telemetry */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <div className="rounded-2xl border border-white/10 bg-black/40 p-4">
              <Globe2 className="mb-2 h-5 w-5 text-amber-300" />
              <p className="text-2xl font-black text-white">{playerCount ?? 0}+</p>
              <p className="text-xs font-medium text-zinc-400">Verified Global Players &amp; Legends</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/40 p-4">
              <Shield className="mb-2 h-5 w-5 text-sky-300" />
              <p className="text-2xl font-black text-white">{clubCount ?? 0}</p>
              <p className="text-xs font-medium text-zinc-400">Real-World Clubs Across {leagueCount ?? 0} Leagues</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/40 p-4">
              <Gavel className="mb-2 h-5 w-5 text-emerald-300" />
              <p className="text-2xl font-black text-white">10 Slots</p>
              <p className="text-xs font-medium text-zinc-400">Server-Locked Multiplayer + AI Rooms</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/40 p-4">
              <BrainCircuit className="mb-2 h-5 w-5 text-purple-300" />
              <p className="text-2xl font-black text-white">Zero OVR</p>
              <p className="text-xs font-medium text-zinc-400">Explainable AI Tactical Evaluation</p>
            </div>
          </div>
        </div>
      </section>

      {/* Core Pillars */}
      <section className="grid gap-4 md:grid-cols-4">
        {[
          {
            title: '10-Slot Live Auctions',
            desc: 'Host or join with a 6-digit code. AI strategists fill remaining slots so every room launches with 10 active clubs.',
            icon: Gavel,
            href: '/auction',
            accent: 'text-amber-300',
          },
          {
            title: 'Interactive Squad Pitch',
            desc: 'Switch formations (4-3-3, 4-2-3-1, 3-5-2, 4-4-2, diamond), assign starters & bench, and verify role fit.',
            icon: LayoutGrid,
            href: '/squad',
            accent: 'text-emerald-300',
          },
          {
            title: 'AI Tactical Director',
            desc: 'Line-by-line evaluation, synergy insights, missing-role alerts, and squad comparison without synthetic OVR.',
            icon: BrainCircuit,
            href: '/ai-manager',
            accent: 'text-sky-300',
          },
          {
            title: 'Explainable Rankings',
            desc: 'Post-auction awards for Best Balanced, Best Attack, Best Defense, and Best Budget Management.',
            icon: Trophy,
            href: '/rankings',
            accent: 'text-yellow-200',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              href={card.href}
              className="group rounded-2xl border border-white/10 bg-[#0d111a]/90 p-5 transition hover:border-amber-400/40 hover:bg-[#111723]"
            >
              <Icon className={`mb-3 h-6 w-6 ${card.accent}`} />
              <h2 className="text-base font-bold text-white group-hover:text-amber-200">{card.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{card.desc}</p>
            </Link>
          );
        })}
      </section>

      {/* Featured Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-extrabold text-white">Featured Collectible Cards</h2>
            <p className="text-xs text-zinc-400">
              Verified profiles &amp; Wikimedia Commons portraits — presentation categories only, zero OVR numbers
            </p>
          </div>
          <Link
            href="/players"
            className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 hover:text-amber-200"
          >
            View All {playerCount ?? 0} Players <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {((featuredPlayers ?? []) as Player[]).map((p) => (
            <PlayerCard key={p.id} player={p} />
          ))}
        </div>
      </section>

      {/* Public Rooms Preview */}
      <section className="rounded-2xl border border-white/10 bg-[#0d111a]/90 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-white">Active &amp; Recent Public Auction Rooms</h2>
            <p className="text-xs text-zinc-400">Jump straight into an open 10-club room or spin up your own</p>
          </div>
          <Link
            href="/auction"
            className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400/25"
          >
            Open Auction Lobby
          </Link>
        </div>

        {recentRooms && recentRooms.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {recentRooms.map((r) => (
              <Link
                key={r.id}
                href={`/auction/${r.room_code}`}
                className="rounded-xl border border-white/10 bg-black/40 p-4 transition hover:border-amber-400/40"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                    {r.room_code}
                  </span>
                  <span className="text-[11px] font-bold uppercase text-emerald-300">{r.status}</span>
                </div>
                <p className="mt-2 truncate text-sm font-bold text-white">{r.name}</p>
                <p className="mt-1 text-xs text-zinc-400">10 Club Slots · Enter Room →</p>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-white/10 bg-black/25 p-6 text-center text-xs text-zinc-400">
            No public rooms open yet —{' '}
            <Link href="/auction" className="font-bold text-amber-300 underline">
              create the first 10-club auction room
            </Link>
            .
          </div>
        )}
      </section>
    </div>
  );
}
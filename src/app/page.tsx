import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  BrainCircuit,
  Gavel,
  Globe2,
  LayoutGrid,
  Shield,
  Shuffle,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { PlayerCard } from '@/components/PlayerCard';
import { ClubCrest } from '@/components/ClubCrest';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Club, Player } from '@/types/football';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const admin = createAdminClient();
  const [
    { count: playerCount },
    { count: clubCount },
    { count: leagueCount },
    { data: featuredPlayers },
    { data: featuredClubs },
    { data: recentRooms },
    { data: recentPurchases },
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
    admin.from('clubs').select('*').eq('is_official_crest', true).limit(6),
    admin
      .from('auction_rooms')
      .select('id, room_code, name, status, mode, visibility, created_at')
      .eq('visibility', 'public')
      .order('created_at', { ascending: false })
      .limit(4),
    admin
      .from('purchases')
      .select('id, price, purchased_at, player:players(id, common_name, position, club_name), participant:room_participants(club_name, manager_name)')
      .order('purchased_at', { ascending: false })
      .limit(6),
  ]);

  return (
    <div className="space-y-10">
      {/* Cinematic Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-slate-900 via-[#0b0f17] to-[#080a0f] p-6 text-white shadow-2xl sm:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-amber-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-sky-500/15 blur-3xl" />

        <div className="relative grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              Football Universe 4.0 · Zero Player OVR
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl">
              Command Your Club.{' '}
              <span className="bg-gradient-to-r from-amber-300 via-yellow-200 to-sky-300 bg-clip-text text-transparent">
                Own the Auction.
              </span>
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              Pick from {clubCount ?? 50} world football clubs, battle smart AI managers, friends, or online opponents
              in real-time 10-club player auctions, toggle Anime &amp; Realistic collectible cards, and master tactics
              with explainable AI diagnostics.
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
                href="/discover"
                className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25"
              >
                <Globe2 className="h-4 w-4 text-amber-300" />
                Discovery Center
              </Link>
              <Link
                href="/players"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/20"
              >
                <Users className="h-4 w-4 text-emerald-300" />
                All {playerCount ?? 0} Players
              </Link>
              <Link
                href="/community"
                className="inline-flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-3 text-sm font-bold text-sky-200 transition hover:bg-sky-500/25"
              >
                <Trophy className="h-4 w-4 text-sky-300" />
                Community &amp; Events
              </Link>
              <Link
                href="/vault"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm font-bold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <Shield className="h-4 w-4 text-emerald-300" />
                My Club Vault &amp; Watchlist
              </Link>
            </div>
          </div>

          {/* Live Universe Telemetry */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <div className="rounded-2xl border border-white/10 bg-black/45 p-4">
              <Globe2 className="mb-2 h-5 w-5 text-amber-300" />
              <p className="text-2xl font-black text-white">{playerCount ?? 0}</p>
              <p className="text-xs font-medium text-zinc-300">Verified Global Players &amp; Legends</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/45 p-4">
              <Shield className="mb-2 h-5 w-5 text-sky-300" />
              <p className="text-2xl font-black text-white">{clubCount ?? 0}</p>
              <p className="text-xs font-medium text-zinc-300">Clubs Across {leagueCount ?? 0} Competitions</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/45 p-4">
              <Gavel className="mb-2 h-5 w-5 text-emerald-300" />
              <p className="text-2xl font-black text-white">3 Modes</p>
              <p className="text-xs font-medium text-zinc-300">AI · Friends · Online Matchmaking</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/45 p-4">
              <BrainCircuit className="mb-2 h-5 w-5 text-purple-300" />
              <p className="text-2xl font-black text-white">Zero OVR</p>
              <p className="text-xs font-medium text-zinc-300">Anime &amp; Realistic Tactical Cards</p>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Auction Modes */}
      <section className="grid gap-4 md:grid-cols-3">
        {[
          {
            title: 'Play with AI / Computer',
            desc: 'Configure AI difficulty, personalities, participating clubs, and smart/random budgets against 9 AI strategists.',
            icon: Bot,
            href: '/auction?mode=ai',
            badge: 'Solo & Co-Op Strategy',
            accent: 'text-amber-600 dark:text-amber-300',
          },
          {
            title: 'Play with Friends',
            desc: 'Create a private 10-slot room, share an invite code or URL, toggle ready states, and bid live with friends.',
            icon: Users,
            href: '/auction?mode=friends',
            badge: 'Private Multiplayer',
            accent: 'text-sky-600 dark:text-sky-300',
          },
          {
            title: 'Random Online Matchmaking',
            desc: 'Join real authenticated managers online with server allocation, reconnect protection & automatic AI fill.',
            icon: Shuffle,
            href: '/auction?mode=matchmaking',
            badge: 'Public Arena',
            accent: 'text-emerald-600 dark:text-emerald-300',
          },
        ].map((m) => {
          const Icon = m.icon;
          return (
            <Link
              key={m.title}
              href={m.href}
              className="group rounded-2xl border border-slate-900/10 bg-white/90 p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-500/50 dark:border-white/10 dark:bg-[#0d111a]/95"
            >
              <div className="mb-3 flex items-center justify-between">
                <Icon className={`h-6 w-6 ${m.accent}`} />
                <span className="rounded-full border border-slate-900/10 bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300">
                  {m.badge}
                </span>
              </div>
              <h2 className="text-base font-extrabold text-slate-900 group-hover:text-amber-600 dark:text-white dark:group-hover:text-amber-200">
                {m.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">{m.desc}</p>
            </Link>
          );
        })}
      </section>

      {/* Featured Verified Club Crests */}
      {featuredClubs && featuredClubs.length > 0 && (
        <section className="rounded-2xl border border-slate-900/10 bg-white/90 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Verified World Club Crests</h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Authentic Wikimedia Commons crests alongside custom studio identities
              </p>
            </div>
            <Link href="/club" className="text-xs font-bold text-amber-600 hover:underline dark:text-amber-300">
              All {clubCount ?? 50} Clubs →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {(featuredClubs as Club[]).map((club) => (
              <Link
                key={club.id}
                href="/club"
                className="flex items-center gap-2.5 rounded-xl border border-slate-900/10 bg-slate-50 p-2.5 transition hover:border-amber-500/40 dark:border-white/10 dark:bg-black/35"
              >
                <ClubCrest club={club} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{club.name}</p>
                  <p className="truncate text-[10px] text-slate-500 dark:text-zinc-400">{club.country}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Featured Cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Featured Collectible Cards</h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400">
              Switch between Anime Illustration &amp; Realistic Portrait in the top bar — zero OVR numbers
            </p>
          </div>
          <Link
            href="/players"
            className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 hover:underline dark:text-amber-300"
          >
            Browse All {playerCount ?? 0} Players <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {((featuredPlayers ?? []) as Player[]).map((p) => (
            <PlayerCard key={p.id} player={p} />
          ))}
        </div>
      </section>

      {/* Public Rooms Preview */}
      <section className="rounded-2xl border border-slate-900/10 bg-white/90 p-6 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Active &amp; Public Auction Rooms</h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400">Jump straight into an open 10-club arena or watch live as a spectator</p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/squad"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900/10 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Squad Builder
            </Link>
            <Link
              href="/rankings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-200"
            >
              <Trophy className="h-3.5 w-3.5" />
              Rankings
            </Link>
          </div>
        </div>

        {recentRooms && recentRooms.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {recentRooms.map((r) => (
              <Link
                key={r.id}
                href={`/auction/${r.room_code}`}
                className="rounded-xl border border-slate-900/10 bg-slate-50 p-4 transition hover:border-amber-500/50 dark:border-white/10 dark:bg-black/40"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-700 dark:text-amber-300">
                    {r.room_code}
                  </span>
                  <span className="text-[11px] font-bold uppercase text-emerald-600 dark:text-emerald-300">{r.status}</span>
                </div>
                <p className="mt-2 truncate text-sm font-bold text-slate-900 dark:text-white">{r.name}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                  Mode: {r.mode?.toUpperCase() ?? 'AI'} · Enter Room →
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-900/15 bg-slate-50 p-6 text-center text-xs text-slate-600 dark:border-white/10 dark:bg-black/25 dark:text-zinc-400">
            No public rooms open yet —{' '}
            <Link href="/auction" className="font-bold text-amber-600 underline dark:text-amber-300">
              launch a 10-club auction room
            </Link>
            .
          </div>
        )}
      </section>

      {/* Trending Recent Auction Signings */}
      {recentPurchases && recentPurchases.length > 0 && (
        <section className="rounded-2xl border border-slate-900/10 bg-white/90 p-6 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Trending Recent Auction Signings</h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400">Live verified purchases completed across Football Universe rooms</p>
            </div>
            <Link href="/community" className="text-xs font-bold text-amber-600 hover:underline dark:text-amber-300">
              Full Community Feed →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recentPurchases.map((pur) => {
              const pObj = pur.player as unknown as { id: string; common_name: string; position: string } | null;
              const partObj = pur.participant as unknown as { club_name: string; manager_name: string } | null;
              if (!pObj) return null;
              return (
                <Link
                  key={pur.id}
                  href={`/players/${pObj.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-900/10 bg-slate-50 px-3.5 py-2.5 transition hover:border-amber-500/40 dark:border-white/10 dark:bg-black/35"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black text-slate-900 dark:text-white">{pObj.common_name}</p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                      Signed by {partObj?.club_name ?? 'Club'} · {pObj.position}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-emerald-500/15 px-2 py-1 text-xs font-black text-emerald-700 dark:text-emerald-300">
                    €{pur.price}M
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

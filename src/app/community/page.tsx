'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Award,
  Calendar,
  ExternalLink,
  GitCompare,
  Heart,
  Medal,
  Plus,
  Shield,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ChallengesPanel,
  FriendsPanel,
  type ChallengeWithMeta,
  type FriendsState,
} from '@/components/community/FriendsChallengesPanels';
import { POOL_MODE_META } from '@/lib/constants';
import type { AuctionEventRecord, CommunityFeedItem, PoolMode } from '@/types/football';

type CommunityTab = 'showcases' | 'friends' | 'challenges' | 'compare' | 'rankings' | 'events' | 'feed';

interface ShowcaseClub {
  user_id: string;
  base_club_id: string | null;
  custom_name: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  stadium_name: string;
  motto: string;
  banner_style?: string;
  manager_name: string;
  followers: number;
  purchases: number;
  rooms_played: number;
  level: number;
  level_title: string;
}

interface LeaderboardEntry {
  userId: string;
  managerName: string;
  clubName: string;
  roomsCount: number;
  totalPurchases: number;
  totalSpent: number;
  savedSquads: number;
  followers: number;
  xp: number;
  level: number;
  title: string;
}

interface ProgressionInfo {
  xp: number;
  level: number;
  title: string;
  nextLevelXp: number;
  progressPct: number;
  roomsCount: number;
  totalPurchases: number;
  savedSquads: number;
  followers: number;
  following: number;
  trophies: { id: string; title: string; unlocked: boolean; detail: string }[];
}

const CARD_SURFACE =
  'rounded-2xl border border-slate-200 bg-white/95 shadow-sm dark:border-white/10 dark:bg-zinc-900/65';

const BANNER_STYLE_GRADIENTS: Record<string, string> = {
  'gradient-clash': 'from-amber-500/20 via-slate-900 to-sky-500/20',
  'clean-carbon': 'from-zinc-900 via-zinc-950 to-slate-900',
  'gold-heritage': 'from-amber-600/30 via-stone-900 to-yellow-600/20',
  'neon-pitch': 'from-emerald-600/25 via-slate-900 to-teal-500/25',
};

export default function CommunityPage() {
  const [tab, setTab] = useState<CommunityTab>('showcases');
  const [showcases, setShowcases] = useState<ShowcaseClub[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [events, setEvents] = useState<AuctionEventRecord[]>([]);
  const [feed, setFeed] = useState<CommunityFeedItem[]>([]);
  const [myFollows, setMyFollows] = useState<string[]>([]);
  const [progression, setProgression] = useState<ProgressionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Friends Comparison state
  const [clubAId, setClubAId] = useState('');
  const [clubBId, setClubBId] = useState('');

  // Create Event form
  const [evTitle, setEvTitle] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evPoolMode, setEvPoolMode] = useState<PoolMode>('mixed_universe');

  // Friends Network & Club Challenges & Feed Post state
  const [friendsData, setFriendsData] = useState<FriendsState>({
    friends: [],
    incoming: [],
    outgoing: [],
    suggestions: [],
  });
  const [challenges, setChallenges] = useState<ChallengeWithMeta[]>([]);
  const [postTitle, setPostTitle] = useState('');
  const [postDetail, setPostDetail] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [cRes, fRes, chRes] = await Promise.all([
        fetch('/api/community'),
        fetch('/api/friends'),
        fetch('/api/challenges'),
      ]);
      const d = await cRes.json();
      const f = fRes.ok ? await fRes.json() : { friends: [], incoming: [], outgoing: [], suggestions: [] };
      const ch = chRes.ok ? await chRes.json() : { challenges: [] };

      setShowcases(d.showcases ?? []);
      setLeaderboard(d.leaderboard ?? []);
      setEvents(d.events ?? []);
      setFeed(d.feed ?? []);
      setMyFollows(d.myFollows ?? []);
      setProgression(d.myProgression ?? null);
      setFriendsData(f);
      setChallenges(ch.challenges ?? []);
      if ((d.showcases ?? []).length >= 1) setClubAId((prev) => prev || d.showcases[0].user_id);
      if ((d.showcases ?? []).length >= 2) setClubBId((prev) => prev || d.showcases[1].user_id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleFollowToggle = async (targetUserId: string) => {
    const isFollowing = myFollows.includes(targetUserId);
    const res = await fetch('/api/community', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: isFollowing ? 'unfollow' : 'follow',
        following_user_id: targetUserId,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setStatusMsg(d.error ?? 'Sign in required to follow managers.');
      return;
    }
    setMyFollows((prev) =>
      isFollowing ? prev.filter((id) => id !== targetUserId) : [...prev, targetUserId],
    );
    setStatusMsg(isFollowing ? 'Unfollowed manager.' : 'Now following manager updates!');
    void loadData();
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const res = await fetch('/api/community', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_event',
        title: evTitle,
        description: evDesc,
        theme: POOL_MODE_META[evPoolMode].label,
        pool_mode: evPoolMode,
        visibility: 'public',
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setStatusMsg(d.error ?? 'Sign in required to host community events.');
      return;
    }
    setEvTitle('');
    setEvDesc('');
    setStatusMsg(`Created community event "${d.event?.title}"!`);
    void loadData();
  };

  const clubA = showcases.find((s) => s.user_id === clubAId);
  const clubB = showcases.find((s) => s.user_id === clubBId);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-3xl border border-amber-500/30 bg-gradient-to-br from-slate-900 via-[#0d121d] to-[#080a10] p-6 text-white shadow-xl sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-xs font-bold mb-3">
            <Users className="w-3.5 h-3.5" />
            SOCIAL &amp; COMMUNITY ECOSYSTEM · ZERO PAY-TO-WIN
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Public Club Showcases, Events &amp; Rankings
          </h1>
          <p className="text-sm text-zinc-300 mt-1 max-w-2xl">
            Follow top tacticians, compare friends&rsquo; auction builds, host themed tournament auction events, and earn progression milestones through pure squad strategy.
          </p>
        </div>

        {progression && (
          <div className="rounded-2xl border border-amber-400/30 bg-black/40 p-4 min-w-[260px] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                Level {progression.level} · {progression.title}
              </span>
              <span className="text-xs font-black text-white">{progression.xp} XP</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-emerald-400"
                style={{ width: `${progression.progressPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-zinc-300">
              <span>{progression.totalPurchases} signings</span>
              <span>{progression.roomsCount} rooms</span>
              <span>{progression.followers} followers</span>
            </div>
          </div>
        )}
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
          {statusMsg}
        </div>
      )}

      {/* Tabs */}
      <div className={`${CARD_SURFACE} p-3 flex flex-wrap gap-1.5`}>
        {[
          { id: 'showcases', label: `Club Showcases (${showcases.length})`, icon: Shield },
          { id: 'friends', label: `Friends Network (${friendsData.friends.length})`, icon: Users },
          { id: 'challenges', label: `Club Challenges (${challenges.length})`, icon: Swords },
          { id: 'compare', label: 'Friends Comparison', icon: GitCompare },
          { id: 'rankings', label: 'Community Rankings', icon: Trophy },
          { id: 'events', label: `Auction Events (${events.length})`, icon: Calendar },
          { id: 'feed', label: 'Activity Feed & Trophies', icon: Activity },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as CommunityTab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                tab === item.id
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-700 dark:text-amber-300'
                  : 'bg-slate-100 border-slate-200 text-slate-700 dark:bg-white/5 dark:border-white/10 dark:text-zinc-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className={`${CARD_SURFACE} p-10 text-center text-sm text-slate-500 dark:text-zinc-400`}>
          Loading Football Universe community ecosystem...
        </div>
      ) : (
        <>
          {/* 1. Public Club Showcases + Follow */}
          {tab === 'showcases' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {showcases.length === 0 ? (
                <div className={`${CARD_SURFACE} p-8 text-sm text-slate-500 dark:text-zinc-400 col-span-full`}>
                  No public clubs published yet. Visit <Link href="/club" className="text-amber-500 font-bold underline">My Club</Link> and enable Public Showcase to appear here!
                </div>
              ) : (
                showcases.map((club) => {
                  const isFollowed = myFollows.includes(club.user_id);
                  const bannerGrad = BANNER_STYLE_GRADIENTS[club.banner_style ?? 'gradient-clash'] ?? BANNER_STYLE_GRADIENTS['gradient-clash'];
                  return (
                    <div
                      key={club.user_id}
                      className={`rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden bg-gradient-to-br ${bannerGrad} text-white shadow-lg flex flex-col justify-between`}
                    >
                      <div className="p-5 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                              Lv.{club.level} · {club.level_title}
                            </div>
                            <h3 className="text-lg font-black">{club.custom_name}</h3>
                            <p className="text-xs text-zinc-300">Manager: {club.manager_name}</p>
                          </div>
                          <div
                            className="w-8 h-8 rounded-full border-2 border-white/40 shrink-0"
                            style={{ background: `linear-gradient(135deg, ${club.primary_color}, ${club.secondary_color})` }}
                          />
                        </div>
                        <p className="text-xs italic text-zinc-300">&ldquo;{club.motto}&rdquo; · {club.stadium_name}</p>
                        <div className="flex flex-wrap gap-3 text-[11px] text-zinc-200 pt-1">
                          <span>{club.purchases} Signings</span>
                          <span>{club.rooms_played} Rooms</span>
                          <span className="inline-flex items-center gap-1">
                            <Heart className="w-3 h-3 text-rose-400" /> {club.followers} Followers
                          </span>
                        </div>
                      </div>
                      <div className="border-t border-white/10 bg-black/35 px-4 py-3 flex items-center justify-between gap-2">
                        <Link
                          href={`/club/share/${club.user_id}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 hover:underline"
                        >
                          View Public Showcase <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          onClick={() => handleFollowToggle(club.user_id)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border ${
                            isFollowed
                              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                              : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                          }`}
                        >
                          {isFollowed ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                          {isFollowed ? 'Following' : 'Follow'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Friends Network Tab (#41) */}
          {tab === 'friends' && (
            <FriendsPanel friendsData={friendsData} setStatusMsg={setStatusMsg} onReload={loadData} />
          )}

          {/* Private Club Challenges Tab (#42) */}
          {tab === 'challenges' && (
            <ChallengesPanel challenges={challenges} setStatusMsg={setStatusMsg} onReload={loadData} />
          )}

          {/* 2. Friends Club Comparison */}
          {tab === 'compare' && (
            <div className={`${CARD_SURFACE} p-6 space-y-5`}>
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <GitCompare className="w-5 h-5 text-amber-500" />
                  Friends Club Comparison
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Compare public clubs across verified signings, rooms competed, progression level, and followers — zero simulated match claims or OVR.
                </p>
              </div>
              {showcases.length < 2 ? (
                <div className="text-sm text-slate-500 dark:text-zinc-400">
                  At least 2 public club showcases are required to compare side by side.
                </div>
              ) : (
                <>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <select
                      value={clubAId}
                      onChange={(e) => setClubAId(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                    >
                      {showcases.map((s) => (
                        <option key={s.user_id} value={s.user_id}>
                          {s.custom_name} ({s.manager_name})
                        </option>
                      ))}
                    </select>
                    <select
                      value={clubBId}
                      onChange={(e) => setClubBId(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                    >
                      {showcases.map((s) => (
                        <option key={s.user_id} value={s.user_id}>
                          {s.custom_name} ({s.manager_name})
                        </option>
                      ))}
                    </select>
                  </div>

                  {clubA && clubB && (
                    <div className="grid sm:grid-cols-2 gap-4">
                      {[clubA, clubB].map((c) => (
                        <div key={c.user_id} className="rounded-2xl border border-slate-200 dark:border-white/10 p-4 space-y-2">
                          <div className="flex items-center justify-between">
                            <h3 className="font-black text-base text-slate-900 dark:text-white">{c.custom_name}</h3>
                            <span className="text-xs font-bold text-amber-600 dark:text-amber-300">Lv.{c.level} {c.level_title}</span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-zinc-400">Manager: {c.manager_name} · Stadium: {c.stadium_name}</p>
                          <div className="grid grid-cols-3 gap-2 pt-2 text-center text-xs">
                            <div className="rounded-lg bg-slate-100 dark:bg-white/5 p-2">
                              <div className="font-black text-emerald-600 dark:text-emerald-400">{c.purchases}</div>
                              <div className="text-[10px] text-slate-500">Signings</div>
                            </div>
                            <div className="rounded-lg bg-slate-100 dark:bg-white/5 p-2">
                              <div className="font-black text-sky-600 dark:text-sky-400">{c.rooms_played}</div>
                              <div className="text-[10px] text-slate-500">Rooms</div>
                            </div>
                            <div className="rounded-lg bg-slate-100 dark:bg-white/5 p-2">
                              <div className="font-black text-rose-500">{c.followers}</div>
                              <div className="text-[10px] text-slate-500">Followers</div>
                            </div>
                          </div>
                          <Link
                            href={`/club/share/${c.user_id}`}
                            className="block text-center mt-2 text-xs font-bold text-amber-600 dark:text-amber-300 hover:underline"
                          >
                            Inspect Full Showcase →
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 3. Community Rankings (Zero Team OVR) */}
          {tab === 'rankings' && (
            <div className={`${CARD_SURFACE} p-6 space-y-4`}>
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  Global Manager Activity Leaderboard
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Formula: 45 XP per Auction Room + 15 XP per Confirmed Signing + 25 XP per Saved Squad + 10 XP per Follower (Zero team OVR, zero pay-to-win).
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-zinc-400 uppercase text-[10px]">
                      <th className="py-2 pr-3">#</th>
                      <th className="py-2 pr-3">Manager / Club</th>
                      <th className="py-2 pr-3">Level</th>
                      <th className="py-2 pr-3">Rooms</th>
                      <th className="py-2 pr-3">Signings</th>
                      <th className="py-2 pr-3">Squads</th>
                      <th className="py-2">XP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {leaderboard.map((row, idx) => (
                      <tr key={row.userId}>
                        <td className="py-2.5 pr-3 font-black text-amber-600 dark:text-amber-300">#{idx + 1}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-slate-900 dark:text-white">{row.managerName}</div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">{row.clubName}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                            Lv.{row.level} · {row.title}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold">{row.roomsCount}</td>
                        <td className="py-2.5 pr-3 font-semibold">{row.totalPurchases}</td>
                        <td className="py-2.5 pr-3 font-semibold">{row.savedSquads}</td>
                        <td className="py-2.5 font-black text-emerald-600 dark:text-emerald-400">{row.xp}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. Tournament-Style Auction Events */}
          {tab === 'events' && (
            <div className="grid lg:grid-cols-12 gap-6">
              <form onSubmit={handleCreateEvent} className={`lg:col-span-5 ${CARD_SURFACE} p-5 space-y-4`}>
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-amber-500" />
                  Organize Themed Auction Event
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Launch a multi-round themed auction competition (zero match gameplay — strictly squad-drafting competition).
                </p>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 dark:text-zinc-300 block mb-1">Event Title</label>
                    <input
                      required
                      minLength={3}
                      value={evTitle}
                      onChange={(e) => setEvTitle(e.target.value)}
                      placeholder="e.g., Icons vs Next-Gen Cup"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 dark:text-zinc-300 block mb-1">Player Pool Format</label>
                    <select
                      value={evPoolMode}
                      onChange={(e) => setEvPoolMode(e.target.value as PoolMode)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    >
                      {(['legends_only', 'present_stars', 'mixed_universe', 'classic_random'] as PoolMode[]).map((m) => (
                        <option key={m} value={m}>
                          {POOL_MODE_META[m].label} — {POOL_MODE_META[m].badge}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 dark:text-zinc-300 block mb-1">Rules / Description</label>
                    <textarea
                      rows={3}
                      value={evDesc}
                      onChange={(e) => setEvDesc(e.target.value)}
                      placeholder="Specify draft format, target squad budget, or round theme..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 font-black"
                  >
                    Publish Auction Event
                  </button>
                </div>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {events.length === 0 ? (
                  <div className={`${CARD_SURFACE} p-8 text-sm text-slate-500 dark:text-zinc-400`}>
                    No auction events published yet — create the first one on the left!
                  </div>
                ) : (
                  events.map((ev) => (
                    <div key={ev.id} className={`${CARD_SURFACE} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold uppercase">
                            {POOL_MODE_META[ev.theme_pool_mode]?.label ?? ev.theme_pool_mode}
                          </span>
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold uppercase">
                            {ev.status}
                          </span>
                        </div>
                        <h3 className="font-black text-base text-slate-900 dark:text-white">{ev.title}</h3>
                        {ev.description && <p className="text-xs text-slate-600 dark:text-zinc-400">{ev.description}</p>}
                      </div>
                      <Link
                        href={`/auction?event_id=${ev.id}&pool_mode=${ev.theme_pool_mode}`}
                        className="shrink-0 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black text-center"
                      >
                        Host Event Room →
                      </Link>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 5. Announcement Feed & Trophy Cabinet */}
          {tab === 'feed' && (
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-3">
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-sky-500" />
                  Club Announcement Feed
                </h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const r = await fetch('/api/community', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ action: 'create_post', title: postTitle, detail: postDetail }),
                    });
                    const j = await r.json();
                    if (!r.ok) {
                      setStatusMsg(j.error ?? 'Sign in to post updates.');
                      return;
                    }
                    setPostTitle('');
                    setPostDetail('');
                    setStatusMsg('Announcement posted to Community Feed!');
                    void loadData();
                  }}
                  className={`${CARD_SURFACE} p-4 space-y-2`}
                >
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      required
                      value={postTitle}
                      onChange={(e) => setPostTitle(e.target.value)}
                      placeholder="Headline (e.g. Completed 4-3-3 XI!)"
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-black/40 dark:text-white"
                    />
                    <input
                      required
                      value={postDetail}
                      onChange={(e) => setPostDetail(e.target.value)}
                      placeholder="Share milestone or auction highlight..."
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-black/40 dark:text-white sm:col-span-2"
                    />
                  </div>
                  <button type="submit" className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-white">
                    Post Update
                  </button>
                </form>

                {feed.length === 0 ? (
                  <div className={`${CARD_SURFACE} p-8 text-sm text-slate-500 dark:text-zinc-400`}>
                    No announcements yet — confirmed signings, club identity updates, and events stream here automatically.
                  </div>
                ) : (
                  feed.map((item) => (
                    <div key={item.id} className={`${CARD_SURFACE} p-4 space-y-2`}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                            {item.event_type} · {item.club_name}
                          </span>
                          <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">{item.title}</h3>
                          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">{item.detail}</p>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {new Date(item.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 pt-1">
                        {(['🔥', '👏', '💎', '🏆'] as const).map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={async () => {
                              const r = await fetch('/api/community', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ action: 'react_post', post_id: item.id, emoji }),
                              });
                              if (r.ok) void loadData();
                            }}
                            className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/10"
                          >
                            {emoji} {Number(item.reactions?.[emoji] ?? 0) || ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="lg:col-span-5 space-y-3">
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Medal className="w-4 h-4 text-amber-500" />
                  Club Trophy Cabinet &amp; Milestones
                </h2>
                {!progression ? (
                  <div className={`${CARD_SURFACE} p-6 text-xs text-slate-500 dark:text-zinc-400`}>
                    Sign in to track your personal Football Universe levels and unlocked achievements.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {progression.trophies.map((t) => (
                      <div
                        key={t.id}
                        className={`${CARD_SURFACE} p-4 flex items-start gap-3 ${
                          t.unlocked ? 'border-amber-500/40' : 'opacity-65'
                        }`}
                      >
                        <Award
                          className={`w-5 h-5 shrink-0 mt-0.5 ${
                            t.unlocked ? 'text-amber-500' : 'text-slate-400'
                          }`}
                        />
                        <div>
                          <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-2">
                            {t.title}
                            {t.unlocked && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px]">
                                UNLOCKED
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">{t.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

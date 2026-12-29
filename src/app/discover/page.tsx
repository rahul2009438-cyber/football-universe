'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Compass,
  Crown,
  Flame,
  Gem,
  GitCompare,
  Layers,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { PlayerCard } from '@/components/PlayerCard';
import { useThemeArt } from '@/components/ThemeArtProvider';
import { CARD_CATEGORY_STYLES } from '@/lib/constants';
import type { ArtStyle, Player } from '@/types/football';

const ERA_DISPLAY: Record<string, string> = {
  active: 'Active Era',
  'modern-legend': 'Modern Legend (2000–2024)',
  'classic-icon': 'Classic Football Icon (Pre-2000)',
};

type DiscoveryTab = 'present' | 'legends' | 'young' | 'gems' | 'positions' | 'compare';
type PositionFocus = 'GK' | 'DEF' | 'MID' | 'WINGER' | 'STRIKER';

interface GemPlayer extends Player {
  gemReason?: string;
}

interface AvailabilityEntry {
  status: 'live_lot' | 'queued' | 'unsold' | 'purchased' | 'available';
  count: number;
  label: string;
}

interface DiscoverResponse {
  counts: {
    totalPlayers: number;
    activeCount: number;
    retiredCount: number;
    youngCount: number;
    hiddenGemCount: number;
    byPosition: Record<string, number>;
    availability: {
      liveLot: number;
      queued: number;
      unsold: number;
      purchased: number;
      availableCatalog: number;
    };
  };
  legendsArchive: Player[];
  presentStars: Player[];
  youngTalents: Player[];
  hiddenGems: GemPlayer[];
  availability: Record<string, AvailabilityEntry>;
}

const AVAIL_BADGE: Record<AvailabilityEntry['status'], string> = {
  live_lot: 'bg-rose-500/20 text-rose-600 dark:text-rose-300 border-rose-500/40',
  queued: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40',
  unsold: 'bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/40',
  purchased: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
  available: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-white/10 dark:text-slate-300 dark:border-white/15',
};

const CARD_SURFACE =
  'rounded-2xl border border-slate-200 bg-white/95 shadow-sm dark:border-white/10 dark:bg-zinc-900/65';

export default function DiscoverPage() {
  const { formatPrice, currency } = useThemeArt();
  const [data, setData] = useState<DiscoverResponse | null>(null);
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<DiscoveryTab>('present');
  const [posFocus, setPosFocus] = useState<PositionFocus>('GK');
  const [portraitMode, setPortraitMode] = useState<ArtStyle>('realistic');
  const [search, setSearch] = useState('');
  const [youngAgeBand, setYoungAgeBand] = useState<'all' | 'u20' | 'u22' | '23-25'>('all');
  const [youngPos, setYoungPos] = useState<string>('ALL');
  const [youngLeague, setYoungLeague] = useState<string>('ALL');
  const [legendEra, setLegendEra] = useState<'all' | 'classic-icon' | 'modern-legend'>('all');
  const [legendPos, setLegendPos] = useState<string>('ALL');
  const [compareList, setCompareList] = useState<Player[]>([]);

  useEffect(() => {
    Promise.all([fetch('/api/discover').then((r) => r.json()), fetch('/api/players').then((r) => r.json())])
      .then(([disc, pl]) => {
        if (disc?.counts) setData(disc);
        const list: Player[] = pl?.players ?? [];
        setAllPlayers(list);
        if (list.length >= 2) {
          const mbappe = list.find((p) => p.id.includes('mbappe')) ?? list[0];
          const haaland = list.find((p) => p.id.includes('haaland')) ?? list[1];
          setCompareList([mbappe, haaland].filter(Boolean));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleCompare = (player: Player) => {
    setCompareList((prev) => {
      if (prev.some((p) => p.id === player.id)) return prev.filter((p) => p.id !== player.id);
      if (prev.length >= 4) return [...prev.slice(1), player];
      return [...prev, player];
    });
  };

  const positionFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = allPlayers.filter((p) => {
      if (posFocus === 'GK') return p.position === 'GK';
      if (posFocus === 'DEF') return p.position === 'DEF';
      if (posFocus === 'MID') return p.position === 'MID';
      if (posFocus === 'WINGER') {
        const secs = (p.secondary_positions ?? []).join(' ').toUpperCase();
        const role = (p.attributes?.tactical_role ?? '').toLowerCase();
        return (
          secs.includes('LW') ||
          secs.includes('RW') ||
          secs.includes('LM') ||
          secs.includes('RM') ||
          role.includes('winger')
        );
      }
      if (posFocus === 'STRIKER') {
        const secs = (p.secondary_positions ?? []).join(' ').toUpperCase();
        return p.position === 'FWD' && !secs.includes('LW') && !secs.includes('RW');
      }
      return true;
    });
    const filtered = q
      ? base.filter(
          (p) =>
            p.common_name.toLowerCase().includes(q) ||
            (p.club_name ?? '').toLowerCase().includes(q) ||
            p.nationality.toLowerCase().includes(q),
        )
      : base;
    return filtered.slice(0, 48);
  }, [allPlayers, posFocus, search]);

  const youngLeagues = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.youngTalents.map((p) => p.league_name).filter(Boolean))].sort();
  }, [data]);

  const activeList: GemPlayer[] = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    let list: GemPlayer[] = [];
    if (tab === 'present') list = data.presentStars;
    else if (tab === 'legends') {
      list = data.legendsArchive.filter((p) => {
        if (legendEra !== 'all' && p.era !== legendEra) return false;
        if (legendPos !== 'ALL' && p.position !== legendPos) return false;
        return true;
      });
    } else if (tab === 'young') {
      list = data.youngTalents.filter((p) => {
        const approxAge = p.age ?? (p.birth_year ? 2026 - p.birth_year : 23);
        if (youngAgeBand === 'u20' && approxAge > 20) return false;
        if (youngAgeBand === 'u22' && approxAge > 22) return false;
        if (youngAgeBand === '23-25' && (approxAge < 23 || approxAge > 25)) return false;
        if (youngPos !== 'ALL' && p.position !== youngPos) return false;
        if (youngLeague !== 'ALL' && p.league_name !== youngLeague) return false;
        return true;
      });
    } else if (tab === 'gems') list = data.hiddenGems;
    else if (tab === 'positions') list = positionFiltered;
    if (!q) return list;
    return list.filter(
      (p) =>
        p.common_name.toLowerCase().includes(q) ||
        (p.club_name ?? '').toLowerCase().includes(q) ||
        p.nationality.toLowerCase().includes(q),
    );
  }, [data, tab, positionFiltered, search, youngAgeBand, youngPos, youngLeague, legendEra, legendPos]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-3xl border border-amber-500/30 bg-gradient-to-br from-slate-900 via-[#0d121d] to-[#080a10] p-6 text-white shadow-xl sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold mb-3">
            <Compass className="w-3.5 h-3.5" />
            PLAYER DISCOVERY CENTER · ZERO OVR
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Scout Stars, Hidden Gems &amp; Legends Archive
          </h1>
          <p className="text-sm text-zinc-300 mt-1 max-w-2xl">
            Verified intelligence across {data?.counts.totalPlayers ?? '...'} players ({data?.counts.activeCount ?? '...'} active pros,{' '}
            {data?.counts.retiredCount ?? '...'} legends). Check live auction availability, discover young talents, and compare up to 4 players.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white/10 border border-white/15 p-1">
            <button
              onClick={() => setPortraitMode('realistic')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                portraitMode === 'realistic' ? 'bg-amber-400 text-slate-950' : 'text-zinc-200'
              }`}
            >
              Realistic
            </button>
            <button
              onClick={() => setPortraitMode('anime')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                portraitMode === 'anime' ? 'bg-amber-400 text-slate-950' : 'text-zinc-200'
              }`}
            >
              Anime
            </button>
          </div>
          <Link
            href="/auction"
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 text-xs font-black"
          >
            Launch Pool in Auction →
          </Link>
        </div>
      </div>

      {/* Availability & DB Summary Strip */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className={`${CARD_SURFACE} p-3.5`}>
            <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">Active Stars</div>
            <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">{data.counts.activeCount}</div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Verified active pros</div>
          </div>
          <div className={`${CARD_SURFACE} p-3.5`}>
            <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">Legendary Archive</div>
            <div className="text-xl font-black text-amber-600 dark:text-amber-400">{data.counts.retiredCount}</div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Verified retired icons</div>
          </div>
          <div className={`${CARD_SURFACE} p-3.5`}>
            <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">Young Radar (U25)</div>
            <div className="text-xl font-black text-sky-600 dark:text-sky-400">{data.counts.youngCount}</div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Born 2001+ active DB</div>
          </div>
          <div className={`${CARD_SURFACE} p-3.5`}>
            <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">Live / Queued</div>
            <div className="text-xl font-black text-rose-600 dark:text-rose-400">
              {data.counts.availability.liveLot + data.counts.availability.queued}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              {data.counts.availability.liveLot} live · {data.counts.availability.queued} queued
            </div>
          </div>
          <div className={`${CARD_SURFACE} p-3.5 col-span-2 sm:col-span-1`}>
            <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">Ready Catalog</div>
            <div className="text-xl font-black text-slate-900 dark:text-white">{data.counts.availability.availableCatalog}</div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">{data.counts.availability.unsold} unsold available</div>
          </div>
        </div>
      )}

      {/* Navigation Tabs & Search */}
      <div className={`${CARD_SURFACE} p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3`}>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'present', label: 'Present Stars', icon: Flame },
            { id: 'legends', label: 'Legendary Archive', icon: Crown },
            { id: 'young', label: 'Young Talent Radar', icon: Sparkles },
            { id: 'gems', label: 'Hidden Gems', icon: Gem },
            { id: 'positions', label: 'Position Discovery', icon: Layers },
            { id: 'compare', label: `Compare (${compareList.length}/4)`, icon: GitCompare },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as DiscoveryTab)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                  tab === item.id
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-700 dark:text-amber-300'
                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200 dark:bg-white/5 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by player, club, nation..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 dark:bg-black/40 dark:border-white/15 dark:text-white focus:outline-none focus:border-amber-400"
          />
        </div>
      </div>

      {/* Young Talent Radar & Legendary Archive Filters */}
      {tab === 'young' && (
        <div className={`${CARD_SURFACE} p-3 flex flex-wrap items-center gap-2 text-xs`}>
          <span className="font-bold text-slate-600 dark:text-zinc-300">Radar Filters:</span>
          <select
            value={youngAgeBand}
            onChange={(e) => setYoungAgeBand(e.target.value as 'all' | 'u20' | 'u22' | '23-25')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          >
            <option value="all">All U25 Ages</option>
            <option value="u20">U20 Wonderkids</option>
            <option value="u22">U22 Emerging</option>
            <option value="23-25">23–25 Prime Prospects</option>
          </select>
          <select
            value={youngPos}
            onChange={(e) => setYoungPos(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          >
            <option value="ALL">All Positions</option>
            <option value="GK">GK</option>
            <option value="DEF">DEF</option>
            <option value="MID">MID</option>
            <option value="FWD">FWD</option>
          </select>
          <select
            value={youngLeague}
            onChange={(e) => setYoungLeague(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          >
            <option value="ALL">All Leagues ({youngLeagues.length})</option>
            {youngLeagues.map((lg) => (
              <option key={lg} value={lg}>
                {lg}
              </option>
            ))}
          </select>
          <span className="ml-auto text-[11px] font-bold text-sky-600 dark:text-sky-300">
            {activeList.length} verified young talent(s)
          </span>
        </div>
      )}

      {tab === 'legends' && (
        <div className={`${CARD_SURFACE} p-3 flex flex-wrap items-center gap-2 text-xs`}>
          <span className="font-bold text-slate-600 dark:text-zinc-300">Archive Filters:</span>
          <select
            value={legendEra}
            onChange={(e) => setLegendEra(e.target.value as 'all' | 'classic-icon' | 'modern-legend')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          >
            <option value="all">All Legend Eras</option>
            <option value="classic-icon">Classic Icons (Pre-2000)</option>
            <option value="modern-legend">Modern Legends (2000–2024)</option>
          </select>
          <select
            value={legendPos}
            onChange={(e) => setLegendPos(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          >
            <option value="ALL">All Positions</option>
            <option value="GK">GK</option>
            <option value="DEF">DEF</option>
            <option value="MID">MID</option>
            <option value="FWD">FWD</option>
          </select>
          <span className="ml-auto text-[11px] font-bold text-amber-600 dark:text-amber-300">
            {activeList.length} legendary record(s)
          </span>
        </div>
      )}

      {/* Position Sub-Selector */}
      {tab === 'positions' && (
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'GK', label: 'Goalkeepers' },
            { id: 'DEF', label: 'Defenders' },
            { id: 'MID', label: 'Midfielders' },
            { id: 'WINGER', label: 'Wingers (LW/RW/LM/RM)' },
            { id: 'STRIKER', label: 'Central Strikers (FWD)' },
          ].map((pf) => (
            <button
              key={pf.id}
              onClick={() => setPosFocus(pf.id as PositionFocus)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                posFocus === pf.id
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-700 dark:text-amber-300'
                  : 'bg-white border-slate-200 text-slate-700 dark:bg-white/5 dark:border-white/10 dark:text-zinc-300'
              }`}
            >
              {pf.label}
            </button>
          ))}
        </div>
      )}

      {/* 4-Player Comparison Studio */}
      {tab === 'compare' && (
        <div className={`${CARD_SURFACE} p-6 space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <GitCompare className="w-5 h-5 text-amber-500" />
                Player Comparison Studio (Up to 4 Players)
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Click &ldquo;+ Compare&rdquo; on any player card to inspect role traits, era, base value, and rarity tier side by side.
              </p>
            </div>
            {compareList.length > 0 && (
              <button
                onClick={() => setCompareList([])}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300"
              >
                Clear All
              </button>
            )}
          </div>

          {compareList.length === 0 ? (
            <div className="text-center py-12 text-slate-500 dark:text-zinc-400 text-sm">
              Select up to 4 players from any discovery tab to compare them side by side.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {compareList.map((p) => {
                const cat = CARD_CATEGORY_STYLES[p.card_category];
                return (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 relative dark:border-white/10 dark:bg-black/30"
                  >
                    <button
                      onClick={() => toggleCompare(p)}
                      className="absolute top-3 right-3 z-30 p-1.5 rounded-lg bg-black/70 hover:bg-rose-600 text-white"
                      aria-label={`Remove ${p.common_name}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <PlayerCard player={p} artStyleOverride={portraitMode} compact />
                    <div className="space-y-1.5 text-xs text-slate-800 dark:text-zinc-200">
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-zinc-400">Rarity Tier</span>
                        <span className="font-bold text-amber-600 dark:text-amber-300">{cat.rarityLabel}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-zinc-400">Position</span>
                        <span className="font-bold">
                          {p.position}
                          {p.secondary_positions?.length ? ` / ${p.secondary_positions.join(',')}` : ''}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-zinc-400">Base Value</span>
                        <span className="font-black text-emerald-600 dark:text-emerald-400">
                          {formatPrice(p.base_auction_value, { includeBaseWhenConverted: currency !== 'EUR' })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-zinc-400">Status</span>
                        <span>{p.is_retired ? 'Retired Legend' : 'Active Pro'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-zinc-400">Era</span>
                        <span>{ERA_DISPLAY[p.era] ?? p.era}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-zinc-400">Foot</span>
                        <span className="capitalize">{p.preferred_foot ?? 'Verified'}</span>
                      </div>
                      <div className="pt-2 border-t border-slate-200 dark:border-white/10">
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mb-1">Tactical Role</div>
                        <div className="font-semibold">{p.attributes?.tactical_role ?? p.position}</div>
                      </div>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {(p.attributes?.playstyle_tags ?? []).slice(0, 4).map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 dark:bg-white/10 dark:text-zinc-200 text-[10px]"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                      <Link
                        href={`/players/${p.id}`}
                        className="block text-center mt-2 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 font-bold"
                      >
                        Full Scouting Report →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Discovery Grid */}
      {tab !== 'compare' && (
        <>
          {loading ? (
            <div className={`${CARD_SURFACE} p-10 text-center text-sm text-slate-500 dark:text-zinc-400`}>
              Loading verified Football Universe discovery intelligence...
            </div>
          ) : activeList.length === 0 ? (
            <div className={`${CARD_SURFACE} p-10 text-center text-sm text-slate-500 dark:text-zinc-400`}>
              No verified players match your current filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {activeList.map((p) => {
                const avail = data?.availability[p.id];
                const isCompared = compareList.some((c) => c.id === p.id);
                const rarity = CARD_CATEGORY_STYLES[p.card_category]?.rarityLabel ?? 'Standard';
                return (
                  <div key={p.id} className={`${CARD_SURFACE} p-3.5 flex flex-col gap-2.5`}>
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold uppercase tracking-wider">
                        {rarity}
                      </span>
                      {avail && (
                        <span className={`px-2 py-0.5 rounded-full border font-semibold ${AVAIL_BADGE[avail.status]}`}>
                          {avail.label}
                        </span>
                      )}
                    </div>

                    <PlayerCard
                      player={p}
                      artStyleOverride={portraitMode}
                      compact
                      actionSlot={
                        <button
                          onClick={() => toggleCompare(p)}
                          className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                            isCompared
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'border-white/15 bg-white/10 text-white hover:bg-white/20'
                          }`}
                        >
                          {isCompared ? '✓ Added' : '+ Compare'}
                        </button>
                      }
                    />

                    {p.gemReason && (
                      <div className="text-[11px] rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-200">
                        {p.gemReason}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <div className="text-xs text-slate-500 dark:text-zinc-500 flex items-center gap-2">
        <Users className="w-3.5 h-3.5" />
        All {data?.counts.totalPlayers ?? 661} records preserve Zero-OVR presentation rules. Rarity tiers denote collectible edition, never simulated ratings.
      </div>
    </div>
  );
}

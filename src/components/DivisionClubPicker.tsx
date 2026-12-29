'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Globe2, Search, Shield, Trophy } from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import type { Club, League } from '@/types/football';

const COUNTRY_FLAGS: Record<string, string> = {
  England: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  Spain: '🇪🇸',
  Italy: '🇮🇹',
  Germany: '🇩🇪',
  France: '🇫🇷',
  Portugal: '🇵🇹',
  Netherlands: '🇳🇱',
  Belgium: '🇧🇪',
  Turkey: '🇹🇷',
  Scotland: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  Austria: '🇦🇹',
  Switzerland: '🇨🇭',
  Denmark: '🇩🇰',
  Norway: '🇳🇴',
  Sweden: '🇸🇪',
  Poland: '🇵🇱',
  Greece: '🇬🇷',
  Croatia: '🇭🇷',
  'Czech Republic': '🇨🇿',
  Romania: '🇷🇴',
  Serbia: '🇷🇸',
  Ukraine: '🇺🇦',
  Bulgaria: '🇧🇬',
  Russia: '🇷🇺',
  Israel: '🇮🇱',
  Europe: '🇪🇺',
  Brazil: '🇧🇷',
  Argentina: '🇦🇷',
  Colombia: '🇨🇴',
  Chile: '🇨🇱',
  Uruguay: '🇺🇾',
  'USA / Canada': '🇺🇸',
  USA: '🇺🇸',
  Canada: '🇨🇦',
  Mexico: '🇲🇽',
  'Saudi Arabia': '🇸🇦',
  Japan: '🇯🇵',
  'South Korea': '🇰🇷',
  India: '🇮🇳',
  China: '🇨🇳',
  Qatar: '🇶🇦',
  'Australia / NZ': '🇦🇺',
  Australia: '🇦🇺',
  'New Zealand': '🇳🇿',
  Egypt: '🇪🇬',
  'South Africa': '🇿🇦',
  Morocco: '🇲🇦',
  Global: '🌍',
};

const CONFEDERATION_LABELS: { id: string; label: string; sub: string }[] = [
  { id: 'ALL', label: 'All World', sub: 'Global Hub' },
  { id: 'UEFA', label: 'Europe', sub: 'UEFA Div 1 & 2' },
  { id: 'CONMEBOL', label: 'South America', sub: 'CONMEBOL' },
  { id: 'CONCACAF', label: 'North America', sub: 'CONCACAF' },
  { id: 'AFC', label: 'Asia & Oceania', sub: 'AFC / A-League' },
  { id: 'CAF', label: 'Africa', sub: 'CAF' },
  { id: 'FIFA', label: 'Legends', sub: 'Classics' },
];

export function countryToFlag(country: string): string {
  return COUNTRY_FLAGS[country] ?? '🏳️';
}

interface DivisionClubPickerProps {
  clubs: Club[];
  leagues: League[];
  selectedClubId?: string | null;
  selectedClubIds?: string[];
  multiSelect?: boolean;
  maxSelect?: number;
  onSelectClub?: (club: Club) => void;
  onToggleClub?: (club: Club) => void;
  compact?: boolean;
}

export function DivisionClubPicker({
  clubs,
  leagues,
  selectedClubId,
  selectedClubIds = [],
  multiSelect = false,
  maxSelect,
  onSelectClub,
  onToggleClub,
  compact = false,
}: DivisionClubPickerProps) {
  const [confed, setConfed] = useState<string>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | 1 | 2>('ALL');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('premier-league');
  const [searchQ, setSearchQ] = useState('');
  const [crestOnly, setCrestOnly] = useState(false);
  const [showLimit, setShowLimit] = useState(60);

  const leagueCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of clubs) {
      map.set(c.league_id, (map.get(c.league_id) ?? 0) + 1);
    }
    return map;
  }, [clubs]);

  const nonEmptyLeagues = useMemo(() => {
    return leagues
      .filter((l) => (leagueCounts.get(l.id) ?? 0) > 0)
      .sort((a, b) => a.tier - b.tier || (leagueCounts.get(b.id) ?? 0) - (leagueCounts.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  }, [leagues, leagueCounts]);

  const visibleLeagues = useMemo(() => {
    return nonEmptyLeagues.filter((l) => {
      if (confed !== 'ALL' && l.confederation !== confed) return false;
      if (tierFilter !== 'ALL' && l.tier !== tierFilter) return false;
      return true;
    });
  }, [nonEmptyLeagues, confed, tierFilter]);

  // Keep selectedLeagueId valid when switching confederation/tier
  useEffect(() => {
    if (visibleLeagues.length === 0) return;
    if (selectedLeagueId !== 'ALL_IN_REGION' && !visibleLeagues.some((l) => l.id === selectedLeagueId)) {
      setSelectedLeagueId(visibleLeagues[0].id);
      setShowLimit(60);
    }
  }, [visibleLeagues, selectedLeagueId]);

  const leagueById = useMemo(() => new Map(leagues.map((l) => [l.id, l])), [leagues]);

  const filteredClubs = useMemo(() => {
    const qLower = searchQ.trim().toLowerCase();
    return clubs
      .filter((c) => {
        if (crestOnly && !(c.is_official_crest && c.logo_url)) return false;
        const lg = leagueById.get(c.league_id);
        if (qLower) {
          const matchesQ =
            c.name.toLowerCase().includes(qLower) ||
            c.short_name.toLowerCase().includes(qLower) ||
            c.country.toLowerCase().includes(qLower) ||
            (c.stadium ?? '').toLowerCase().includes(qLower) ||
            (lg?.name ?? '').toLowerCase().includes(qLower);
          if (!matchesQ) return false;
          if (confed !== 'ALL' && lg?.confederation !== confed) return false;
          if (tierFilter !== 'ALL' && lg?.tier !== tierFilter) return false;
          return true;
        }
        if (selectedLeagueId === 'ALL_IN_REGION') {
          if (confed !== 'ALL' && lg?.confederation !== confed) return false;
          if (tierFilter !== 'ALL' && lg?.tier !== tierFilter) return false;
          return true;
        }
        return c.league_id === selectedLeagueId;
      })
      .sort((a, b) => Number(Boolean(b.is_official_crest)) - Number(Boolean(a.is_official_crest)) || a.name.localeCompare(b.name));
  }, [clubs, searchQ, crestOnly, selectedLeagueId, confed, tierFilter, leagueById]);

  const activeLeague = leagueById.get(selectedLeagueId);
  const shownClubs = filteredClubs.slice(0, showLimit);
  const hasMore = filteredClubs.length > showLimit;

  return (
    <div className="overflow-hidden rounded-3xl border border-amber-500/25 bg-white/95 shadow-xl dark:border-white/10 dark:bg-[#0b101b]/95">
      {/* EA FC / eFootball Top Confederation Bar & Global Search */}
      <div className="border-b border-slate-900/10 bg-slate-50/90 p-3.5 sm:p-4 dark:border-white/10 dark:bg-black/40">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CONFEDERATION_LABELS.map((r) => {
              const countInConf =
                r.id === 'ALL'
                  ? clubs.length
                  : clubs.filter((c) => leagueById.get(c.league_id)?.confederation === r.id).length;
              if (r.id !== 'ALL' && countInConf === 0) return null;
              const active = confed === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setConfed(r.id);
                    setShowLimit(60);
                  }}
                  className={`rounded-xl px-3 py-1.5 text-left transition ${
                    active
                      ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-black shadow-sm'
                      : 'border border-slate-900/10 bg-white text-slate-700 hover:border-amber-500/40 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300'
                  }`}
                >
                  <span className="block text-[11px] font-black leading-tight">{r.label}</span>
                  <span className={`block text-[9px] font-semibold ${active ? 'text-black/75' : 'text-slate-400 dark:text-zinc-500'}`}>
                    {countInConf} clubs
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[210px] flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => {
                  setSearchQ(e.target.value);
                  setShowLimit(60);
                }}
                placeholder="Search club, league, country..."
                className="w-full rounded-xl border border-slate-900/15 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-white/10 dark:bg-black/60 dark:text-white"
              />
            </div>

            <div className="flex items-center rounded-xl border border-slate-900/10 bg-white p-0.5 text-[11px] font-bold dark:border-white/10 dark:bg-black/50">
              {(['ALL', 1, 2] as const).map((t) => (
                <button
                  key={String(t)}
                  type="button"
                  onClick={() => setTierFilter(t)}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    tierFilter === t
                      ? 'bg-sky-500 text-black font-extrabold'
                      : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  {t === 'ALL' ? 'All Divs' : `Div ${t}`}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setCrestOnly((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                crestOnly
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-900/10 bg-white text-slate-600 dark:border-white/10 dark:bg-black/50 dark:text-zinc-300'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Verified Crests
            </button>
          </div>
        </div>
      </div>

      {/* eFootball / EA FC Split Stage: Left Division Menu | Right Club Crest Grid */}
      <div className="grid lg:grid-cols-12">
        {/* Division Selector Column */}
        <div
          className={`border-b border-slate-900/10 bg-slate-50/50 p-3 lg:col-span-4 lg:border-b-0 lg:border-r dark:border-white/10 dark:bg-black/25 ${
            compact ? 'max-h-[340px]' : 'max-h-[520px]'
          } overflow-y-auto`}
        >
          <div className="mb-2 flex items-center justify-between px-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <Trophy className="h-3 w-3 text-amber-500" /> Country &amp; Division ({visibleLeagues.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedLeagueId('ALL_IN_REGION');
                setShowLimit(60);
              }}
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                selectedLeagueId === 'ALL_IN_REGION'
                  ? 'bg-amber-500 text-black'
                  : 'text-sky-600 hover:bg-sky-500/10 dark:text-sky-300'
              }`}
            >
              View All
            </button>
          </div>

          <div className="space-y-1">
            {visibleLeagues.map((lg) => {
              const active = !searchQ && selectedLeagueId === lg.id;
              const cnt = leagueCounts.get(lg.id) ?? 0;
              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => {
                    setSearchQ('');
                    setSelectedLeagueId(lg.id);
                    setShowLimit(60);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                    active
                      ? 'border-amber-500/70 bg-gradient-to-r from-amber-500/20 to-yellow-500/5 text-slate-900 shadow-sm dark:text-white'
                      : 'border-transparent hover:border-slate-900/10 hover:bg-white dark:hover:border-white/10 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="text-base leading-none" title={lg.country}>
                      {countryToFlag(lg.country)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">{lg.name}</p>
                      <p className="truncate text-[10px] text-slate-500 dark:text-zinc-400">
                        {lg.country} · {lg.logo_code ?? lg.confederation}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-black ${
                        lg.tier === 1
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      }`}
                    >
                      DIV {lg.tier}
                    </span>
                    <span className="min-w-[24px] rounded-md bg-slate-900/5 px-1.5 py-0.5 text-center font-mono text-[10px] font-bold text-slate-700 dark:bg-white/10 dark:text-zinc-200">
                      {cnt}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Club Crest Grid Column */}
        <div
          className={`p-3.5 sm:p-4 lg:col-span-8 ${
            compact ? 'max-h-[340px]' : 'max-h-[520px]'
          } overflow-y-auto`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {searchQ ? (
                <Search className="h-4 w-4 text-sky-500" />
              ) : (
                <Globe2 className="h-4 w-4 text-amber-500" />
              )}
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-zinc-100">
                {searchQ
                  ? `Global Search: "${searchQ}" (${filteredClubs.length} clubs)`
                  : selectedLeagueId === 'ALL_IN_REGION'
                    ? `All Clubs in Region (${filteredClubs.length})`
                    : `${countryToFlag(activeLeague?.country ?? '')} ${activeLeague?.name ?? 'Division'} — ${filteredClubs.length} Clubs`}
              </h3>
            </div>
            {multiSelect && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                Selected: {selectedClubIds.length}
                {maxSelect ? ` / ${maxSelect}` : ''}
              </span>
            )}
          </div>

          {shownClubs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-900/15 p-8 text-center text-xs text-slate-500 dark:border-white/10 dark:text-zinc-400">
              No clubs matched your current division or search filter.
            </div>
          ) : (
            <div className={`grid gap-2.5 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'}`}>
              {shownClubs.map((club) => {
                const isSelected = multiSelect
                  ? selectedClubIds.includes(club.id)
                  : selectedClubId === club.id;
                const lg = leagueById.get(club.league_id);
                return (
                  <button
                    key={club.id}
                    type="button"
                    onClick={() => (multiSelect ? onToggleClub?.(club) : onSelectClub?.(club))}
                    className={`group relative flex flex-col items-center rounded-2xl border p-3 text-center transition ${
                      isSelected
                        ? 'border-amber-500 bg-gradient-to-b from-amber-500/20 to-amber-500/5 shadow-md ring-1 ring-amber-400/50'
                        : 'border-slate-900/10 bg-slate-50/70 hover:-translate-y-0.5 hover:border-amber-500/45 hover:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.07]'
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-black shadow">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}

                    <div className="mb-2 mt-1 flex items-center justify-center">
                      <ClubCrest club={club} size={compact ? 'md' : 'lg'} />
                    </div>

                    <p className="line-clamp-1 w-full text-xs font-extrabold text-slate-900 dark:text-white">
                      {club.name}
                    </p>
                    <p className="mt-0.5 line-clamp-1 w-full text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                      {club.short_name} · {countryToFlag(club.country)} {lg ? `Div ${lg.tier}` : club.country}
                    </p>

                    <div className="mt-1.5 flex items-center gap-1">
                      {club.is_official_crest ? (
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
                          <Shield className="h-2.5 w-2.5" /> Official Crest
                        </span>
                      ) : (
                        <span className="rounded bg-slate-900/10 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500 dark:bg-white/10 dark:text-zinc-400">
                          Vector Identity
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {hasMore && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setShowLimit((n) => n + 60)}
                className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-bold text-amber-700 transition hover:bg-amber-500/20 dark:text-amber-300"
              >
                Show More Clubs ({filteredClubs.length - showLimit} remaining)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

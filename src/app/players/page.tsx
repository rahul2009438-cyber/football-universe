'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark, Camera, Check, Database, Eye, Filter, Palette, Plus, Search, Star, Upload, X } from 'lucide-react';
import { PlayerCard } from '@/components/PlayerCard';
import { useThemeArt } from '@/components/ThemeArtProvider';
import type { League, Player, WatchlistItem } from '@/types/football';

const CATEGORIES = ['ALL', 'Gold Elite', 'Legendary', 'Icon', 'Blue All-Star', 'Special Edition', 'Common'];

function valueVerdict(baseVal: number, pos: string): { label: string; cls: string } {
  const adj = pos === 'GK' ? baseVal * 1.15 : baseVal;
  if (adj <= 20) return { label: 'Budget Friendly', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35' };
  if (adj <= 45) return { label: 'Fairly Priced', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/35' };
  if (adj <= 72) return { label: 'Potentially Good Value', cls: 'bg-amber-500/20 text-amber-300 border-amber-400/35' };
  return { label: 'Expensive', cls: 'bg-rose-500/20 text-rose-300 border-rose-400/35' };
}

export default function PlayersPage() {
  const { artStyle, setArtStyle, formatPrice } = useThemeArt();
  const [players, setPlayers] = useState<Player[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [watchlistMap, setWatchlistMap] = useState<Map<string, WatchlistItem>>(new Map());
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState('');
  const [position, setPosition] = useState('ALL');
  const [league, setLeague] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [era, setEra] = useState('all');
  const [sort, setSort] = useState('base_auction_value');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [poolView, setPoolView] = useState<'all' | 'upcoming' | 'current'>('all');

  const [showImport, setShowImport] = useState(false);
  const [importJson, setImportJson] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const [watchTarget, setWatchTarget] = useState<Player | null>(null);
  const [watchPriority, setWatchPriority] = useState<'high' | 'medium' | 'low'>('high');
  const [watchMaxBid, setWatchMaxBid] = useState<string>('45');
  const [watchNotes, setWatchNotes] = useState<string>('');
  const [watchMsg, setWatchMsg] = useState<string | null>(null);

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q,
        position,
        league,
        category,
        era,
        sort,
        order: sortOrder,
        page: String(page),
        limit: '20',
      });
      const res = await fetch(`/api/players?${params.toString()}`);
      const data = await res.json();
      setPlayers(data.players ?? []);
      setTotal(data.total ?? 0);
      setTotalPages(data.totalPages ?? 1);
    } finally {
      setLoading(false);
    }
  }, [q, position, league, category, era, sort, sortOrder, page]);

  useEffect(() => {
    loadPlayers();
  }, [loadPlayers]);

  useEffect(() => {
    fetch('/api/clubs')
      .then((r) => r.json())
      .then((d) => setLeagues(d.leagues ?? []));
    fetch('/api/profile')
      .then((r) => r.json())
      .then((d) => {
        const ids = new Set<string>((d.collection ?? []).map((c: { player_id: string }) => c.player_id));
        setSavedIds(ids);
        const wMap = new Map<string, WatchlistItem>();
        for (const w of d.watchlist ?? []) {
          wMap.set(w.player_id, w);
        }
        setWatchlistMap(wMap);
      })
      .catch(() => {});
  }, []);

  async function toggleCollect(playerId: string) {
    const res = await fetch('/api/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ player_id: playerId }),
    });
    if (res.status === 401) {
      alert('Please sign in first to bookmark players into your club collection.');
      return;
    }
    const data = await res.json();
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (data.saved) next.add(playerId);
      else next.delete(playerId);
      return next;
    });
  }

  async function saveWatchlist(e: React.FormEvent) {
    e.preventDefault();
    if (!watchTarget) return;
    setWatchMsg(null);
    const res = await fetch('/api/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        player_id: watchTarget.id,
        priority: watchPriority,
        max_personal_bid: watchMaxBid ? Number(watchMaxBid) : null,
        preferred_position: watchTarget.position,
        notes: watchNotes,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setWatchMsg(d.error || 'Please sign in first');
      return;
    }
    setWatchlistMap((prev) => {
      const next = new Map(prev);
      next.set(watchTarget.id, d.item);
      return next;
    });
    setWatchTarget(null);
  }

  async function removeWatchlist(playerId: string) {
    const res = await fetch(`/api/watchlist?player_id=${encodeURIComponent(playerId)}`, { method: 'DELETE' });
    if (res.ok) {
      setWatchlistMap((prev) => {
        const next = new Map(prev);
        next.delete(playerId);
        return next;
      });
    }
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setImportStatus(null);
    try {
      const parsed = JSON.parse(importJson);
      const payload = Array.isArray(parsed) ? { players: parsed } : parsed;
      const res = await fetch('/api/players/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');
      const dupMsg = data.duplicatesSkipped?.length ? ` · ${data.duplicatesSkipped.length} duplicate(s) skipped` : '';
      const failMsg = data.failedCount ? ` · ${data.failedCount} failed validation (${data.failedRecords?.[0]?.reason ?? ''})` : '';
      setImportStatus(`Imported ${data.importedCount} record(s)${dupMsg}${failMsg}.`);
      if (data.importedCount > 0) setImportJson('');
      loadPlayers();
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : 'Invalid JSON format');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-600 dark:text-amber-300">
            <Database className="h-3.5 w-3.5" />
            Verified Global Database · Zero OVR Ratings
          </div>
          <h1 className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl dark:text-white">Global Player Collection</h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            {total} verified active pros &amp; retired legends via Wikidata/Wikipedia &amp; Wikimedia Commons · Expandable via Authorized JSON Importer
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/players/quality"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <Database className="h-3.5 w-3.5" /> Data Quality Center
          </Link>
          {/* Art Style Toggle */}
          <div className="inline-flex rounded-xl border border-slate-900/15 bg-white p-1 dark:border-white/15 dark:bg-black/50">
            <button
              type="button"
              onClick={() => setArtStyle('anime')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                artStyle === 'anime' ? 'bg-amber-400 text-black' : 'text-slate-600 dark:text-zinc-300'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              Anime Cards
            </button>
            <button
              type="button"
              onClick={() => setArtStyle('realistic')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                artStyle === 'realistic' ? 'bg-sky-400 text-black' : 'text-slate-600 dark:text-zinc-300'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              Realistic
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowImport(!showImport)}
            className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-2 text-xs font-bold text-sky-700 hover:bg-sky-500/20 dark:text-sky-200"
          >
            <Upload className="h-4 w-4" />
            Import Dataset
          </button>
        </div>
      </div>

      {/* Private Watchlist Modal */}
      {watchTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={saveWatchlist}
            className="w-full max-w-md space-y-4 rounded-2xl border border-amber-400/40 bg-white p-5 shadow-2xl dark:bg-[#0d111a]"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                  Private Auction Watchlist
                </p>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">{watchTarget.common_name}</h3>
              </div>
              <button type="button" onClick={() => setWatchTarget(null)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Your watchlist &amp; personal max bid stay strictly private and are never exposed to other managers or AI bots.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-zinc-300">Priority Level</label>
                <select
                  value={watchPriority}
                  onChange={(e) => setWatchPriority(e.target.value as 'high' | 'medium' | 'low')}
                  className="w-full rounded-xl border border-slate-900/15 bg-slate-50 p-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
                >
                  <option value="high">High Priority Target</option>
                  <option value="medium">Medium Target</option>
                  <option value="low">Bargain Watch</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-zinc-300">Private Max Bid (€M)</label>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={watchMaxBid}
                  onChange={(e) => setWatchMaxBid(e.target.value)}
                  className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-zinc-300">Scouting Notes</label>
              <input
                type="text"
                value={watchNotes}
                onChange={(e) => setWatchNotes(e.target.value)}
                placeholder="e.g., Target starter for 4-3-3 inverted wing..."
                className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
              />
            </div>
            {watchMsg && <p className="text-xs text-rose-500">{watchMsg}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 py-2.5 text-xs font-extrabold text-black"
            >
              Save Private Shortlist Target
            </button>
          </form>
        </div>
      )}

      {/* Scalable Dataset Importer */}
      {showImport && (
        <form
          onSubmit={handleImport}
          className="space-y-3 rounded-2xl border border-sky-500/30 bg-white/95 p-4 dark:bg-[#0d131f]"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-slate-900 dark:text-white">Authorized JSON Dataset Importer (Duplicate-Safe)</p>
            <button type="button" onClick={() => setShowImport(false)} className="text-xs text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white">
              Close
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Paste JSON array of players with{' '}
            <code className="text-sky-600 dark:text-sky-300">
              full_name, nationality, nationality_code, position (GK|DEF|MID|FWD), club_name, league_name, data_source, image_license
            </code>
            . OVR fields are strictly disallowed.
          </p>
          <textarea
            rows={4}
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            placeholder='[{"full_name":"Rivaldo","nationality":"Brazil","nationality_code":"BR","position":"MID","club_name":"World Legends XI","league_name":"World Football Legends","card_category":"Legendary","is_retired":true,"data_source":"Authorized Club Archive","image_license":"CC-BY-SA","base_auction_value":80}]'
            className="w-full rounded-xl border border-slate-900/15 bg-slate-50 p-3 font-mono text-xs text-slate-900 outline-none focus:border-sky-400 dark:border-white/10 dark:bg-black/50 dark:text-zinc-200"
          />
          <div className="flex items-center justify-between gap-3">
            {importStatus && <span className="text-xs text-amber-600 dark:text-amber-300">{importStatus}</span>}
            <button
              type="submit"
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-sky-400 px-4 py-2 text-xs font-extrabold text-black hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" />
              Import &amp; Deduplicate
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm md:grid-cols-6 dark:border-white/10 dark:bg-[#0d111a]/90">
        <div className="relative md:col-span-2">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search player, club, or nationality..."
            className="w-full rounded-xl border border-slate-900/15 bg-slate-50 py-2.5 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-amber-400/50 dark:border-white/10 dark:bg-black/50 dark:text-white"
          />
        </div>

        <select
          value={position}
          onChange={(e) => {
            setPage(1);
            setPosition(e.target.value);
          }}
          className="rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-black/60 dark:text-zinc-200"
        >
          <option value="ALL">All Positions (GK/DEF/MID/FWD)</option>
          <option value="GK">GK — Goalkeepers</option>
          <option value="DEF">DEF — Defenders</option>
          <option value="MID">MID — Midfielders</option>
          <option value="FWD">FWD — Forwards</option>
        </select>

        <select
          value={league}
          onChange={(e) => {
            setPage(1);
            setLeague(e.target.value);
          }}
          className="rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-black/60 dark:text-zinc-200"
        >
          <option value="ALL">All Competitions ({leagues.length})</option>
          {leagues.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name} ({l.country})
            </option>
          ))}
        </select>

        <select
          value={category}
          onChange={(e) => {
            setPage(1);
            setCategory(e.target.value);
          }}
          className="rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-black/60 dark:text-zinc-200"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === 'ALL' ? 'All Card Categories' : c}
            </option>
          ))}
        </select>

        <div className="flex gap-1.5">
          <select
            value={era}
            onChange={(e) => {
              setPage(1);
              setEra(e.target.value);
            }}
            className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-2 py-2.5 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-black/60 dark:text-zinc-200"
          >
            <option value="all">Active + Legends</option>
            <option value="active">Active Pros</option>
            <option value="retired">Retired Legends</option>
          </select>
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setSortOrder(e.target.value === 'common_name' || e.target.value === 'nationality' ? 'asc' : 'desc');
            }}
            className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-2 py-2.5 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-black/60 dark:text-zinc-200"
          >
            <option value="base_auction_value">Valuation</option>
            <option value="common_name">Name</option>
            <option value="nationality">Nation</option>
            <option value="birth_year">Birth Year</option>
          </select>
          <button
            type="button"
            onClick={() => setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
            className="shrink-0 rounded-xl border border-slate-900/15 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-700 dark:border-white/10 dark:bg-black/60 dark:text-zinc-200"
            title="Toggle sort direction"
          >
            {sortOrder === 'desc' ? '↓' : '↑'}
          </button>
        </div>
      </div>

      {/* Auction Pool & Value Intelligence Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/90 px-4 py-2.5 text-xs dark:border-white/10 dark:bg-[#0d111a]">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `All Verified Players (${total})` },
            { id: 'current', label: 'Current Auction Pool Ready' },
            { id: 'upcoming', label: 'Upcoming / Scheduled Rotation Pool' },
          ].map((pv) => (
            <button
              key={pv.id}
              type="button"
              onClick={() => {
                setPoolView(pv.id as typeof poolView);
                if (pv.id === 'upcoming') setEra('retired');
                else if (pv.id === 'current') setEra('active');
                else setEra('all');
                setPage(1);
              }}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                poolView === pv.id ? 'bg-amber-400 text-black' : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              {pv.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-slate-500 dark:text-zinc-400">
          Availability varies by host room filters; unscheduled players are not guaranteed per lot.
        </span>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-96 animate-pulse rounded-2xl border border-slate-900/10 bg-slate-200/50 dark:border-white/10 dark:bg-white/[0.03]" />
          ))}
        </div>
      ) : players.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-900/15 bg-white/50 p-12 text-center dark:border-white/15 dark:bg-black/30">
          <Filter className="mx-auto mb-2 h-8 w-8 text-slate-400" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">No players matched your filters</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">Try clearing search terms or switching league/category filters.</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {players.map((p) => {
            const isSaved = savedIds.has(p.id);
            const watchItem = watchlistMap.get(p.id);
            const verdict = valueVerdict(p.base_auction_value, p.position);
            return (
              <div key={p.id} className="flex flex-col gap-1.5">
                <PlayerCard
                  player={p}
                  actionSlot={
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          watchItem
                            ? removeWatchlist(p.id)
                            : (setWatchTarget(p), setWatchMaxBid(String(Math.max(15, p.base_auction_value))))
                        }
                        title={
                          watchItem
                            ? `In Watchlist (Max ${watchItem.max_personal_bid ? formatPrice(watchItem.max_personal_bid) : 'Unset'}) — click to remove`
                            : 'Add to Private Watchlist'
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                          watchItem
                            ? 'border-amber-400/60 bg-amber-400/25 text-amber-200'
                            : 'border-white/15 bg-white/10 text-zinc-200 hover:bg-white/20'
                        }`}
                      >
                        {watchItem ? <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCollect(p.id)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                          isSaved
                            ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/15 bg-white/10 text-zinc-200 hover:bg-white/20'
                        }`}
                      >
                        {isSaved ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  }
                />
                <div className="flex items-center justify-between px-1 text-[10px]">
                  <span className={`rounded-full border px-2 py-0.5 font-bold ${verdict.cls}`}>{verdict.label}</span>
                  <span className="text-slate-500 dark:text-zinc-400">
                    {p.is_retired ? 'Legend Pool' : 'Active Pool'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-slate-900/15 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200"
          >
            Previous
          </button>
          <span className="text-xs text-slate-600 dark:text-zinc-400">
            Page <strong className="text-slate-900 dark:text-white">{page}</strong> of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-lg border border-slate-900/15 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

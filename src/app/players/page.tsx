'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bookmark, Check, Database, Filter, Plus, Search, Upload } from 'lucide-react';
import { PlayerCard } from '@/components/PlayerCard';
import type { League, Player } from '@/types/football';

const CATEGORIES = ['ALL', 'Gold Elite', 'Legendary', 'Icon', 'Blue All-Star', 'Special Edition', 'Common'];

export default function PlayersPage() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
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

  const [showImport, setShowImport] = useState(false);
  const [importJson, setImportJson] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);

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
        order: sort === 'common_name' ? 'asc' : 'desc',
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
  }, [q, position, league, category, era, sort, page]);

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
      setImportStatus(`Imported ${data.importedCount} player record(s) cleanly.`);
      setImportJson('');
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
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-300">
            <Database className="h-3.5 w-3.5" />
            Verified Global Database · No OVR Ratings
          </div>
          <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Global Player Collection</h1>
          <p className="text-xs text-zinc-400">
            Currently {total} verified active pros &amp; retired legends (seeded curated scope, expandable via JSON import) · Wikimedia Commons &amp; Wikipedia metadata
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowImport(!showImport)}
          className="inline-flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/10 px-4 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/20"
        >
          <Upload className="h-4 w-4" />
          Import Authorized Dataset
        </button>
      </div>

      {/* Scalable Dataset Importer */}
      {showImport && (
        <form
          onSubmit={handleImport}
          className="space-y-3 rounded-2xl border border-sky-400/30 bg-[#0d131f] p-4"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-white">Authorized JSON Dataset Importer (Duplicate-Safe)</p>
            <button type="button" onClick={() => setShowImport(false)} className="text-xs text-zinc-400 hover:text-white">
              Close
            </button>
          </div>
          <p className="text-xs text-zinc-400">
            Paste JSON array of players with{' '}
            <code className="text-sky-300">
              full_name, nationality, nationality_code, position (GK|DEF|MID|FWD), club_name, league_name, data_source, image_license
            </code>
            . OVR fields are strictly disallowed.
          </p>
          <textarea
            rows={4}
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            placeholder='[{"full_name":"Rivaldo","nationality":"Brazil","nationality_code":"BR","position":"MID","club_name":"World Legends XI","league_name":"World Football Legends","card_category":"Legendary","is_retired":true,"data_source":"Authorized Club Archive","image_license":"CC-BY-SA","base_auction_value":80}]'
            className="w-full rounded-xl border border-white/10 bg-black/50 p-3 font-mono text-xs text-zinc-200 outline-none focus:border-sky-400"
          />
          <div className="flex items-center justify-between gap-3">
            {importStatus && <span className="text-xs text-amber-300">{importStatus}</span>}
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
      <div className="grid gap-3 rounded-2xl border border-white/10 bg-[#0d111a]/90 p-4 md:grid-cols-6">
        <div className="relative md:col-span-2">
          <Search className="absolute left-3 top-3 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search player, club, or nationality..."
            className="w-full rounded-xl border border-white/10 bg-black/50 py-2.5 pl-9 pr-3 text-xs text-white outline-none focus:border-amber-400/50"
          />
        </div>

        <select
          value={position}
          onChange={(e) => {
            setPage(1);
            setPosition(e.target.value);
          }}
          className="rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-xs text-zinc-200 outline-none"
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
          className="rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-xs text-zinc-200 outline-none"
        >
          <option value="ALL">All Leagues &amp; Competitions</option>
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
          className="rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-xs text-zinc-200 outline-none"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === 'ALL' ? 'All Card Categories' : c}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={era}
            onChange={(e) => {
              setPage(1);
              setEra(e.target.value);
            }}
            className="w-full rounded-xl border border-white/10 bg-black/60 px-2.5 py-2.5 text-xs text-zinc-200 outline-none"
          >
            <option value="all">Active + Legends</option>
            <option value="active">Active Pros</option>
            <option value="retired">Retired Legends</option>
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-black/60 px-2.5 py-2.5 text-xs text-zinc-200 outline-none"
          >
            <option value="base_auction_value">Sort: Valuation</option>
            <option value="common_name">Sort: Name</option>
            <option value="nationality">Sort: Nation</option>
          </select>
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-96 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
          ))}
        </div>
      ) : players.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-black/30 p-12 text-center">
          <Filter className="mx-auto mb-2 h-8 w-8 text-zinc-500" />
          <p className="text-sm font-bold text-white">No players matched your filters</p>
          <p className="mt-1 text-xs text-zinc-400">Try clearing search terms or switching league/category filters.</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {players.map((p) => {
            const isSaved = savedIds.has(p.id);
            return (
              <PlayerCard
                key={p.id}
                player={p}
                actionSlot={
                  <button
                    type="button"
                    onClick={() => toggleCollect(p.id)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      isSaved
                        ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/15'
                    }`}
                  >
                    {isSaved ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                    {isSaved ? 'Saved' : 'Scout'}
                  </button>
                }
              />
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
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs text-zinc-400">
            Page <strong className="text-white">{page}</strong> of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
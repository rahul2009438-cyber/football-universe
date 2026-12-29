'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Award, Trophy } from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { useThemeArt } from '@/components/ThemeArtProvider';
import type { Club, RankingEntry, RoomParticipant } from '@/types/football';

function RankingsContent() {
  const { formatPrice } = useThemeArt();
  const searchParams = useSearchParams();
  const initialRoom = searchParams.get('room') ?? '';

  const [rooms, setRooms] = useState<{ id: string; room_code: string; name: string; status: string }[]>([]);
  const [selectedCode, setSelectedCode] = useState(initialRoom);
  const [rankings, setRankings] = useState<RankingEntry[]>([]);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/clubs')
      .then((r) => r.json())
      .then((d) => setClubs(d.clubs ?? []));
  }, []);

  useEffect(() => {
    setLoading(true);
    const url = selectedCode ? `/api/rankings?room=${selectedCode}` : '/api/rankings';
    fetch(url)
      .then((r) => r.json())
      .then((d) => {
        setRooms(d.rooms ?? []);
        setRankings(d.rankings ?? []);
        setParticipants(d.participants ?? []);
        if (!selectedCode && d.activeRoom?.room_code) {
          setSelectedCode(d.activeRoom.room_code);
        }
      })
      .finally(() => setLoading(false));
  }, [selectedCode]);

  const partMap = new Map(participants.map((p) => [p.id, p]));
  const clubById = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const clubByName = useMemo(() => new Map(clubs.map((c) => [c.name.toLowerCase(), c])), [clubs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-600 dark:text-amber-300">
            <Trophy className="h-3.5 w-3.5" />
            Explainable Post-Auction Club Standings
          </div>
          <h1 className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">
            Room Rankings &amp; Tactical Awards
          </h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Evaluated on positional coverage, tactical balance, bench depth &amp; budget efficiency — zero hidden player OVR.
          </p>
        </div>

        <select
          value={selectedCode}
          onChange={(e) => setSelectedCode(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-amber-700 shadow-sm dark:border-white/15 dark:bg-black/60 dark:text-amber-300"
        >
          {rooms.map((r) => (
            <option key={r.id} value={r.room_code} className="bg-white text-slate-900 dark:bg-zinc-900 dark:text-white">
              {r.room_code} — {r.name} ({r.status})
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500 dark:text-zinc-400">Loading room rankings...</div>
      ) : rankings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-10 text-center text-xs text-slate-600 dark:border-white/15 dark:bg-black/30 dark:text-zinc-400">
          No completed auction rankings in this room yet. Finish a live auction in{' '}
          <Link href="/auction" className="font-bold text-amber-600 underline dark:text-amber-300">
            Live Auction Arena
          </Link>{' '}
          to generate full 10-club tactical standings.
        </div>
      ) : (
        <div className="space-y-3">
          {rankings.map((r) => {
            const p = partMap.get(r.participant_id);
            const club =
              (p?.club_id ? clubById.get(p.club_id) : undefined) ??
              (p?.club_name ? clubByName.get(p.club_name.toLowerCase()) : undefined) ??
              null;

            return (
              <div
                key={r.id}
                className={`rounded-2xl border p-5 shadow-sm ${
                  r.overall_rank === 1
                    ? 'border-amber-500/50 bg-gradient-to-r from-amber-50 via-white to-white dark:border-amber-400/50 dark:from-amber-950/40 dark:via-[#0d111a] dark:to-[#0d111a]'
                    : 'border-slate-200 bg-white/95 dark:border-white/10 dark:bg-[#0d111a]/90'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-400/20 text-base font-black text-amber-700 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-300">
                      #{r.overall_rank}
                    </span>
                    <ClubCrest club={club} fallbackName={p?.club_name ?? 'Club'} size="sm" />
                    <div>
                      <p className="text-base font-extrabold text-slate-900 dark:text-white">
                        {p?.club_name ?? 'Club'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        {p?.is_ai ? `AI (${p.ai_personality})` : p?.manager_name} · {r.metrics.squad_count} players · Spent{' '}
                        {formatPrice(r.metrics.total_spent, { includeBaseWhenConverted: true })}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {r.category_awards.map((award) => (
                      <span
                        key={award}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-400/40 dark:text-amber-200"
                      >
                        <Award className="h-3 w-3" />
                        {award}
                      </span>
                    ))}
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-700 dark:text-zinc-300">{r.explanation}</p>

                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-5">
                  <div className="rounded-lg bg-slate-100 p-2 dark:bg-black/40">
                    <span className="text-slate-500 dark:text-zinc-400">Balance</span>
                    <p className="font-bold text-slate-900 dark:text-white">{r.metrics.balance_score}%</p>
                  </div>
                  <div className="rounded-lg bg-slate-100 p-2 dark:bg-black/40">
                    <span className="text-slate-500 dark:text-zinc-400">Coverage</span>
                    <p className="font-bold text-slate-900 dark:text-white">{r.metrics.positional_coverage_score}%</p>
                  </div>
                  <div className="rounded-lg bg-slate-100 p-2 dark:bg-black/40">
                    <span className="text-slate-500 dark:text-zinc-400">Tactical Fit</span>
                    <p className="font-bold text-slate-900 dark:text-white">{r.metrics.tactical_suitability_score}%</p>
                  </div>
                  <div className="rounded-lg bg-slate-100 p-2 dark:bg-black/40">
                    <span className="text-slate-500 dark:text-zinc-400">Bench Depth</span>
                    <p className="font-bold text-slate-900 dark:text-white">{r.metrics.bench_depth_score}%</p>
                  </div>
                  <div className="rounded-lg bg-slate-100 p-2 dark:bg-black/40">
                    <span className="text-slate-500 dark:text-zinc-400">Budget Eff.</span>
                    <p className="font-bold text-emerald-700 dark:text-emerald-300">
                      {r.metrics.budget_efficiency_score}%
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function RankingsPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500 dark:text-zinc-400">Loading Rankings...</div>}>
      <RankingsContent />
    </Suspense>
  );
}
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Database, ShieldCheck } from 'lucide-react';
import { AppShell } from '@/components/AppShell';

interface QualitySnapshot {
  checkedAt: string;
  players: {
    total: number;
    active: number;
    retired: number;
    missingPortraits: number;
    invalidPortraitProtocol: number;
    missingBirthYear: number;
    missingCareerInfo: number;
    duplicateCount: number;
    duplicateNames: { name: string; ids: string[] }[];
    ovrViolations: number;
    completenessPct: number;
  };
  clubs: {
    total: number;
    officialCrests: number;
    customAlternativeIdentities: number;
    countriesCount: number;
    leaguesCount: number;
  };
  issues: { id: string; name: string; issue: string }[];
}

export default function PlayerDataQualityPage() {
  const [data, setData] = useState<QualitySnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/data-quality')
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
              <Database className="h-4 w-4" /> Player Universe 2.0 · Verification Center
            </span>
            <h1 className="mt-1 text-2xl font-black text-slate-900 dark:text-white">Player &amp; Club Data Quality Center</h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Live database integrity scan for verified portraits, birth years, duplicate prevention, crest licensing, and Zero-OVR compliance.
            </p>
          </div>
          <Link href="/players" className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold dark:border-white/10 dark:bg-[#0d111a]">
            ← Back to Players
          </Link>
        </div>

        {loading || !data ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-white/10 dark:bg-[#0d111a]">
            Running live Postgres verification scan...
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <p className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Verified Players</p>
                <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{data.players.total}</p>
                <p className="text-xs text-slate-600 dark:text-zinc-300">
                  {data.players.active} Active · {data.players.retired} Legends
                </p>
              </div>
              <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4">
                <p className="text-[11px] font-bold uppercase text-sky-700 dark:text-sky-300">Metadata Completeness</p>
                <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{data.players.completenessPct}%</p>
                <p className="text-xs text-slate-600 dark:text-zinc-300">
                  Missing Birth Year: {data.players.missingBirthYear} · Missing Portraits: {data.players.missingPortraits}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
                <p className="text-[11px] font-bold uppercase text-amber-700 dark:text-amber-300">Clubs &amp; Crests</p>
                <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{data.clubs.total}</p>
                <p className="text-xs text-slate-600 dark:text-zinc-300">
                  {data.clubs.officialCrests} Official · {data.clubs.customAlternativeIdentities} Custom Identities
                </p>
              </div>
              <div className="rounded-2xl border border-purple-500/30 bg-purple-500/10 p-4">
                <p className="text-[11px] font-bold uppercase text-purple-700 dark:text-purple-300">Integrity &amp; Zero-OVR</p>
                <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                  {data.players.duplicateCount === 0 && data.players.ovrViolations === 0 ? 'PASS' : 'REVIEW'}
                </p>
                <p className="text-xs text-slate-600 dark:text-zinc-300">
                  Duplicates: {data.players.duplicateCount} · OVR Fields: {data.players.ovrViolations}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#0d111a]">
              <div className="flex items-center gap-2">
                {data.issues.length === 0 ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-amber-500" />
                )}
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  Audit Findings ({data.issues.length} flagged record(s))
                </h2>
              </div>
              {data.issues.length === 0 ? (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-300">
                  <ShieldCheck className="h-4 w-4" /> Every player record has verified portrait URL, birth year, career summary, unique full name, and zero OVR attributes.
                </p>
              ) : (
                <ul className="mt-3 space-y-1.5 text-xs">
                  {data.issues.map((iss) => (
                    <li key={`${iss.id}-${iss.issue}`} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-black/40">
                      <Link href={`/players/${iss.id}`} className="font-bold text-amber-600 hover:underline dark:text-amber-300">
                        {iss.name}
                      </Link>
                      {' — '}
                      <span className="text-slate-600 dark:text-zinc-300">{iss.issue}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[11px] text-slate-400">
                Scan timestamp: {new Date(data.checkedAt).toUTCString()} · Global Coverage: {data.clubs.countriesCount} countries across {data.clubs.leaguesCount} divisions.
              </p>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRightLeft, BrainCircuit, Compass, FileText, Gavel, LayoutGrid, MessageSquare, Search, Send, Sparkles, Target, Vault } from 'lucide-react';
import { useThemeArt } from '@/components/ThemeArtProvider';
import type { Player, PurchaseRecord, RoomParticipant, SquadAnalysisReport, SquadRecord } from '@/types/football';

interface RoomSummary {
  id: string;
  room_code: string;
  name: string;
  status: string;
}

interface SquadSelectionMeta {
  label: string;
  playerIds: string[];
  formation: string;
  tacticalStyle: string;
  budgetRemaining: number;
  budgetStarting: number;
  totalSpent: number;
}

export default function AIManagerPage() {
  const { formatPrice } = useThemeArt();
  const [tab, setTab] = useState<'analysis' | 'scout' | 'compare' | 'assistant'>('analysis');
  const [ownedVaultPlayers, setOwnedVaultPlayers] = useState<Player[]>([]);
  const [scoutQuery, setScoutQuery] = useState('Find active left wingers under my remaining budget');
  const [scoutPosition, setScoutPosition] = useState<'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD'>('ALL');
  const [scoutEra, setScoutEra] = useState<'all' | 'active' | 'retired'>('all');
  const [scoutLoading, setScoutLoading] = useState(false);
  const [scoutMatches, setScoutMatches] = useState<
    { player: Player; why_matched: string; data_confidence: 'High' | 'Medium'; fits_budget: boolean }[]
  >([]);
  const [scoutBudgetApplied, setScoutBudgetApplied] = useState<number | null>(null);
  const [scoutingReport, setScoutingReport] = useState<{
    player_name: string;
    position: string;
    strengths: string[];
    limitations: string[];
    position_suitability: string[];
    data_confidence: string;
    verified_evidence: string[];
  } | null>(null);
  const [architectPlan, setArchitectPlan] = useState<{
    recommended_formation: string;
    starters: { slot_label: string; role: string; player: Player | null }[];
    bench: Player[];
    unassigned_slots: number;
    explanation: string;
  } | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [selectedRoomCode, setSelectedRoomCode] = useState<string>('');
  const [roomParticipants, setRoomParticipants] = useState<RoomParticipant[]>([]);
  const [roomPurchases, setRoomPurchases] = useState<PurchaseRecord[]>([]);
  const [savedSquad, setSavedSquad] = useState<SquadRecord | null>(null);

  const [slotAId, setSlotAId] = useState<string>('SAVED');
  const [slotBId, setSlotBId] = useState<string>('');
  const [formationA, setFormationA] = useState('4-3-3');
  const [formationB, setFormationB] = useState('4-2-3-1');
  const [reportA, setReportA] = useState<SquadAnalysisReport | null>(null);
  const [reportB, setReportB] = useState<SquadAnalysisReport | null>(null);
  const [loading, setLoading] = useState(false);

  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'ai'; text: string }[]>([
    {
      role: 'ai',
      text: 'Welcome to the Football Universe 3.0 Tactical Briefing Room. Ask about auction bidding discipline, formation suitability, or owned squad balance — zero synthetic OVR scores, pure tactical analysis.',
    },
  ]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/vault').then((r) => r.json()),
      fetch('/api/rooms').then((r) => r.json()),
      fetch('/api/squads').then((r) => r.json()),
    ]).then(([vData, rData, sData]) => {
      const vaultPlayers = ((vData.allPurchases ?? []) as (PurchaseRecord & { player?: Player })[])
        .map((p) => p.player)
        .filter((p): p is Player => Boolean(p));
      setOwnedVaultPlayers(vaultPlayers);
      const roomList: RoomSummary[] = rData.rooms ?? [];
      setRooms(roomList);
      const firstSaved: SquadRecord | null = sData.squads?.[0] ?? null;
      setSavedSquad(firstSaved);
      if (roomList.length > 0) {
        setSelectedRoomCode(roomList[0].room_code);
      } else if (firstSaved) {
        setSelectedRoomCode('SAVED');
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedRoomCode || selectedRoomCode === 'SAVED') {
      setRoomParticipants([]);
      setRoomPurchases([]);
      setSlotAId('SAVED');
      setSlotBId('');
      return;
    }

    fetch(`/api/rooms/${selectedRoomCode}`)
      .then((r) => r.json())
      .then((d) => {
        const parts: RoomParticipant[] = d.participants ?? [];
        const pur: PurchaseRecord[] = d.purchases ?? [];
        setRoomParticipants(parts);
        setRoomPurchases(pur);
        const withPlayers = parts.filter((pt) => pur.some((x) => x.participant_id === pt.id));
        if (withPlayers.length >= 2) {
          setSlotAId(withPlayers[0].id);
          setSlotBId(withPlayers[1].id);
        } else if (parts.length >= 2) {
          setSlotAId(parts[0].id);
          setSlotBId(parts[1].id);
        }
      });
  }, [selectedRoomCode]);

  function resolveSelection(key: string, defaultFormation: string): SquadSelectionMeta {
    if (key === 'SAVED' && savedSquad) {
      const ids = [
        ...Object.values(savedSquad.lineup?.starters ?? {}).filter(Boolean),
        ...(savedSquad.lineup?.bench ?? []),
        ...(savedSquad.lineup?.reserves ?? []),
      ] as string[];
      const ownedSet = new Set(ownedVaultPlayers.map((p) => p.id));
      const uniqueIds = [...new Set(ids)].filter((id) => ownedSet.has(id));
      const estValue = uniqueIds
        .map((id) => ownedVaultPlayers.find((p) => p.id === id)?.base_auction_value ?? 20)
        .reduce((a, b) => a + b, 0);
      return {
        label: savedSquad.name,
        playerIds: uniqueIds,
        formation: savedSquad.formation || defaultFormation,
        tacticalStyle: savedSquad.tactical_style || 'Balanced Possession',
        budgetRemaining: Math.max(0, 750 - estValue),
        budgetStarting: 750,
        totalSpent: estValue,
      };
    }

    const part = roomParticipants.find((p) => p.id === key);
    if (part) {
      const mine = roomPurchases.filter((p) => p.participant_id === part.id);
      const spent = mine.reduce((s, p) => s + p.price, 0);
      return {
        label: `${part.club_name} (${part.is_ai ? part.ai_personality : part.manager_name})`,
        playerIds: mine.map((p) => p.player_id),
        formation: defaultFormation,
        tacticalStyle: part.is_ai ? part.ai_personality || 'Balanced' : 'Balanced Possession',
        budgetRemaining: part.budget_remaining,
        budgetStarting: part.budget_starting,
        totalSpent: spent,
      };
    }

    return {
      label: 'Empty Club Vault',
      playerIds: [],
      formation: defaultFormation,
      tacticalStyle: 'Balanced Possession',
      budgetRemaining: 0,
      budgetStarting: 750,
      totalSpent: 0,
    };
  }

  const metaA = resolveSelection(slotAId, formationA);
  const metaB = resolveSelection(slotBId, formationB);

  async function runAnalysis() {
    setLoading(true);
    try {
      const reqs = [
        fetch('/api/ai/analyze-squad', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            player_ids: metaA.playerIds,
            formation: formationA,
            tactical_style: metaA.tacticalStyle,
            budget_remaining: metaA.budgetRemaining,
            budget_starting: metaA.budgetStarting,
            total_spent: metaA.totalSpent,
          }),
        }),
      ];
      if (metaB.playerIds.length > 0 || slotBId) {
        reqs.push(
          fetch('/api/ai/analyze-squad', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              player_ids: metaB.playerIds,
              formation: formationB,
              tactical_style: metaB.tacticalStyle,
              budget_remaining: metaB.budgetRemaining,
              budget_starting: metaB.budgetStarting,
              total_spent: metaB.totalSpent,
            }),
          }),
        );
      }
      const resps = await Promise.all(reqs);
      const dataList = await Promise.all(resps.map((r) => r.json()));
      setReportA(dataList[0]?.report ?? null);
      setReportB(dataList[1]?.report ?? null);
    } finally {
      setLoading(false);
    }
  }

  async function askAssistant(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim() || asking) return;
    const q = question.trim();
    setQuestion('');
    setChatHistory((prev) => [...prev, { role: 'user', text: q }]);
    setAsking(true);
    try {
      const names = metaA.playerIds
        .map(
          (id) =>
            roomPurchases.find((p) => p.player_id === id)?.player?.common_name ??
            ownedVaultPlayers.find((p) => p.id === id)?.common_name,
        )
        .filter(Boolean);
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: q, formation: formationA, squad_names: names }),
      });
      const d = await res.json();
      setChatHistory((prev) => [...prev, { role: 'ai', text: d.reply || 'No response.' }]);
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-purple-600 dark:text-purple-300">
            <BrainCircuit className="h-3.5 w-3.5" />
            Explainable AI Squad Intelligence · Owned Vaults Only · Zero OVR
          </div>
          <h1 className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">
            AI Manager &amp; Tactical Diagnostics
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-black/40">
          {[
            { id: 'analysis', label: 'Squad Analysis', icon: Sparkles },
            { id: 'scout', label: 'AI Scout & Architect', icon: Compass },
            { id: 'compare', label: 'Compare Squads', icon: ArrowRightLeft },
            { id: 'assistant', label: 'AI Football Assistant', icon: MessageSquare },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  tab === t.id
                    ? 'bg-amber-400/25 text-amber-800 dark:bg-amber-400/20 dark:text-amber-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab !== 'assistant' && tab !== 'scout' && rooms.length === 0 && !savedSquad ? (
        <div className="rounded-3xl border border-dashed border-amber-500/40 bg-white/95 p-10 text-center dark:bg-[#0d111a]/95">
          <Vault className="mx-auto mb-3 h-10 w-10 text-amber-400" />
          <h2 className="text-lg font-black text-slate-900 dark:text-white">No Auction Club Vaults Available Yet</h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 dark:text-zinc-400">
            AI Manager analyzes real purchased club vaults from auction rooms (never synthetic Universal First XI presets). Join an auction room to draft players first.
          </p>
          <Link href="/auction" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-black">
            <Gavel className="h-4 w-4" /> Enter Live Auction
          </Link>
        </div>
      ) : (
        tab !== 'assistant' && tab !== 'scout' && (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-700 dark:text-zinc-300">Auction Room / Vault:</span>
                <select
                  value={selectedRoomCode}
                  onChange={(e) => setSelectedRoomCode(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.room_code}>
                      Room {r.room_code} — {r.name} ({r.status})
                    </option>
                  ))}
                  {savedSquad && <option value="SAVED">My Saved Vault Squad ({savedSquad.name})</option>}
                </select>
              </div>

              <button
                type="button"
                onClick={runAnalysis}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-5 py-2.5 text-xs font-extrabold text-black shadow-sm hover:brightness-105 disabled:opacity-50"
              >
                <BrainCircuit className="h-4 w-4" />
                {loading ? 'Running AI Tactical Engine...' : 'Run Explainable AI Analysis'}
              </button>
            </div>

            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-50/70 p-2.5 dark:border-amber-400/20 dark:bg-black/35">
                <span className="font-bold text-amber-800 dark:text-amber-300">Club A ({metaA.playerIds.length} purchased):</span>
                {roomParticipants.length > 0 && (
                  <select
                    value={slotAId}
                    onChange={(e) => setSlotAId(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
                  >
                    {roomParticipants.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.slot_number} {p.club_name}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={formationA}
                  onChange={(e) => setFormationA(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold text-amber-700 dark:border-white/10 dark:bg-black/60 dark:text-amber-300"
                >
                  <option>4-3-3</option>
                  <option>4-2-3-1</option>
                  <option>4-4-2</option>
                  <option>3-5-2</option>
                  <option>4-1-2-1-2</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-500/25 bg-sky-50/70 p-2.5 dark:border-sky-400/20 dark:bg-black/35">
                <span className="font-bold text-sky-800 dark:text-sky-300">Club B ({metaB.playerIds.length} purchased):</span>
                {roomParticipants.length > 0 && (
                  <select
                    value={slotBId}
                    onChange={(e) => setSlotBId(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
                  >
                    {roomParticipants.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.slot_number} {p.club_name}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={formationB}
                  onChange={(e) => setFormationB(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold text-sky-700 dark:border-white/10 dark:bg-black/60 dark:text-sky-300"
                >
                  <option>4-2-3-1</option>
                  <option>4-3-3</option>
                  <option>4-4-2</option>
                  <option>3-5-2</option>
                  <option>4-1-2-1-2</option>
                </select>
              </div>
            </div>
          </div>
        )
      )}

      {tab === 'analysis' && reportA && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-amber-500/35 bg-white/95 p-5 shadow-sm dark:border-amber-400/30 dark:bg-[#0d111a]/95">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              {metaA.label} · Engine: {reportA.engine} {reportA.model_used ? `(${reportA.model_used})` : ''}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-zinc-200">{reportA.executive_summary}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Object.entries(reportA.assessments).map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">{k.replace('_', ' ')}</p>
                <p className="mt-1 text-lg font-black text-amber-600 dark:text-amber-300">{v.grade}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">{v.reason}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Formation &amp; Balance</h3>
              <p className="text-xs text-slate-700 dark:text-zinc-300">{reportA.formation_suitability}</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400">{reportA.tactical_balance}</p>
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{reportA.budget_efficiency}</p>
            </div>

            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Player Combinations &amp; Synergy</h3>
              <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700 dark:text-zinc-300">
                {reportA.player_combinations.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
              <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                <Target className="h-4 w-4 text-sky-600 dark:text-sky-300" /> Smart Purchase Recommendations
              </h3>
              {reportA.recommended_targets.map((t) => (
                <div key={t.id} className="rounded-lg bg-slate-50 p-2.5 text-xs dark:bg-black/40">
                  <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                    <span>
                      {t.name} ({t.position})
                    </span>
                    <span className="text-amber-700 dark:text-amber-300">{formatPrice(t.base_value)}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">{t.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'compare' && (
        <div className="grid gap-5 lg:grid-cols-2">
          {[
            { label: `${metaA.label} (${formationA})`, report: reportA, border: 'border-amber-500/35 dark:border-amber-400/35' },
            { label: `${metaB.label} (${formationB})`, report: reportB, border: 'border-sky-500/35 dark:border-sky-400/35' },
          ].map((side) => (
            <div key={side.label} className={`space-y-4 rounded-2xl border ${side.border} bg-white/95 p-5 shadow-sm dark:bg-[#0d111a]/95`}>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">{side.label}</h2>
              {!side.report ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Run AI Analysis above to compare Club A and Club B side-by-side (descriptive, never predicts match winners).
                </p>
              ) : (
                <>
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-zinc-300">{side.report.executive_summary}</p>
                  <div className="space-y-2">
                    {Object.entries(side.report.assessments).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-black/40">
                        <span className="capitalize text-slate-700 dark:text-zinc-300">{k.replace('_', ' ')}</span>
                        <span className="font-extrabold text-amber-700 dark:text-amber-300">{v.grade}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{side.report.budget_efficiency}</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Recommended formations: {side.report.recommended_formations.join(', ')}
                  </p>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'scout' && (
        <div className="space-y-6">
          {/* AI Natural Language Scout & Multi-Filter Search */}
          <div className="rounded-2xl border border-emerald-500/30 bg-white/95 p-5 shadow-sm dark:bg-[#0d111a]/95">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-base font-black text-slate-900 dark:text-white">
                  <Search className="h-4 w-4 text-emerald-500" /> AI Football Scout &amp; Natural-Language Search
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Searches verified active &amp; legendary players with zero fabricated stats and deterministic offline fallback.
                  {scoutBudgetApplied !== null && ` Applied remaining room budget: ${formatPrice(scoutBudgetApplied)}.`}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setScoutLoading(true);
                  try {
                    const res = await fetch('/api/ai/scout', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ action: 'architect', room_code: selectedRoomCode !== 'SAVED' ? selectedRoomCode : undefined }),
                    });
                    const d = await res.json();
                    if (d.plan) setArchitectPlan(d.plan);
                  } finally {
                    setScoutLoading(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-extrabold text-white"
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Run AI Squad Architect (Owned Only)
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setScoutLoading(true);
                setScoutingReport(null);
                try {
                  const res = await fetch('/api/ai/scout', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      action: 'search',
                      query: scoutQuery,
                      room_code: selectedRoomCode !== 'SAVED' ? selectedRoomCode : undefined,
                      filters: { position: scoutPosition, era: scoutEra },
                    }),
                  });
                  const d = await res.json();
                  setScoutMatches(d.matches ?? []);
                  setScoutBudgetApplied(d.remainingBudgetApplied ?? null);
                } finally {
                  setScoutLoading(false);
                }
              }}
              className="mt-4 grid gap-2 sm:grid-cols-6"
            >
              <input
                type="text"
                value={scoutQuery}
                onChange={(e) => setScoutQuery(e.target.value)}
                placeholder='e.g. "Find active left wingers under my remaining budget"'
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white sm:col-span-3"
              />
              <select
                value={scoutPosition}
                onChange={(e) => setScoutPosition(e.target.value as typeof scoutPosition)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-white/10 dark:bg-black/50 dark:text-white"
              >
                <option value="ALL">All Positions</option>
                <option value="GK">GK</option>
                <option value="DEF">DEF</option>
                <option value="MID">MID</option>
                <option value="FWD">FWD</option>
              </select>
              <select
                value={scoutEra}
                onChange={(e) => setScoutEra(e.target.value as typeof scoutEra)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-white/10 dark:bg-black/50 dark:text-white"
              >
                <option value="all">Active + Legends</option>
                <option value="active">Active Only</option>
                <option value="retired">Legends Only</option>
              </select>
              <button
                type="submit"
                disabled={scoutLoading}
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-black disabled:opacity-50"
              >
                {scoutLoading ? 'Scouting...' : 'Scout Players'}
              </button>
            </form>

            {scoutMatches.length > 0 && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {scoutMatches.map((m) => (
                  <div key={m.player.id} className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs dark:border-white/10 dark:bg-black/40">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link href={`/players/${m.player.id}`} className="font-black text-slate-900 hover:underline dark:text-white">
                          {m.player.common_name}
                        </Link>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">{m.why_matched}</p>
                      </div>
                      <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {formatPrice(m.player.base_auction_value)}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-[10px]">
                      <span className="text-slate-500">Confidence: <strong>{m.data_confidence}</strong></span>
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch('/api/ai/scout', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ action: 'report', player_id: m.player.id }),
                          });
                          const d = await r.json();
                          if (d.report) setScoutingReport(d.report);
                        }}
                        className="inline-flex items-center gap-1 font-bold text-amber-600 hover:underline dark:text-amber-300"
                      >
                        <FileText className="h-3 w-3" /> Full Scouting Report
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {scoutingReport && (
              <div className="mt-4 rounded-2xl border border-amber-400/35 bg-amber-400/5 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    AI Scouting Report: {scoutingReport.player_name} ({scoutingReport.position})
                  </h3>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    Data Confidence: {scoutingReport.data_confidence}
                  </span>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div>
                    <p className="font-bold text-emerald-600 dark:text-emerald-300">Strengths</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-700 dark:text-zinc-300">
                      {scoutingReport.strengths.map((s, idx) => <li key={idx}>{s}</li>)}
                    </ul>
                  </div>
                  <div>
                    <p className="font-bold text-amber-600 dark:text-amber-300">Limitations</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-700 dark:text-zinc-300">
                      {scoutingReport.limitations.map((s, idx) => <li key={idx}>{s}</li>)}
                    </ul>
                  </div>
                  <div>
                    <p className="font-bold text-sky-600 dark:text-sky-300">Verified Evidence &amp; Fit</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-700 dark:text-zinc-300">
                      {scoutingReport.verified_evidence.map((s, idx) => <li key={idx}>{s}</li>)}
                    </ul>
                    <p className="mt-1 text-[10px] text-slate-500">Formations: {scoutingReport.position_suitability.join(', ')}</p>
                  </div>
                </div>
              </div>
            )}

            {architectPlan && (
              <div className="mt-4 rounded-2xl border border-sky-500/35 bg-sky-500/5 p-4 text-xs">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  AI Squad Architect — Recommended {architectPlan.recommended_formation} (Owned Players Only)
                </h3>
                <p className="mt-1 text-slate-600 dark:text-zinc-300">{architectPlan.explanation}</p>
                {architectPlan.starters.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {architectPlan.starters.map((st, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-white/10 dark:bg-black/40">
                        <span className="text-[10px] font-bold text-sky-600 dark:text-sky-300">{st.slot_label} ({st.role})</span>
                        <p className="font-bold text-slate-900 dark:text-white">{st.player ? st.player.common_name : 'Open Slot'}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'assistant' && (
        <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/95">
          <div className="h-[380px] space-y-3 overflow-y-auto pr-2">
            {chatHistory.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl p-3 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-12 border border-amber-500/35 bg-amber-50 text-slate-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100'
                    : 'mr-12 border border-slate-200 bg-slate-50 text-slate-800 dark:border-white/10 dark:bg-black/45 dark:text-zinc-200'
                }`}
              >
                <span className="mb-1 block text-[10px] font-bold uppercase text-slate-500 dark:text-zinc-400">
                  {m.role === 'user' ? 'You' : 'AI Tactical Director'}
                </span>
                {m.text}
              </div>
            ))}
          </div>
          <form onSubmit={askAssistant} className="mt-4 flex gap-2 border-t border-slate-200 pt-3 dark:border-white/10">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about formations, auction bidding strategy, or squad weaknesses..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-white/10 dark:bg-black/50 dark:text-white"
            />
            <button
              type="submit"
              disabled={asking}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-black disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {asking ? 'Thinking...' : 'Ask'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

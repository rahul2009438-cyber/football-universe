'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { BrainCircuit, Check, LayoutGrid, Save, Share2, Sparkles, Wand2, X } from 'lucide-react';
import { FORMATIONS, POSITION_COLORS } from '@/lib/constants';
import { PlayerCard } from '@/components/PlayerCard';
import type { Player, SquadAnalysisReport } from '@/types/football';

function SquadBuilderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomCode = searchParams.get('room')?.toUpperCase() ?? '';

  const [rooms, setRooms] = useState<{ id: string; room_code: string; name: string; status: string }[]>([]);
  const [formation, setFormation] = useState<string>('4-3-3');
  const [tacticalStyle, setTacticalStyle] = useState<string>('Balanced Possession');
  const [squadName, setSquadName] = useState<string>('Universe First XI');
  const [availablePlayers, setAvailablePlayers] = useState<Player[]>([]);
  const [starters, setStarters] = useState<Record<string, string | null>>({});
  const [bench, setBench] = useState<string[]>([]);
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>(null);
  const [dragPlayerId, setDragPlayerId] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [participantId, setParticipantId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<SquadAnalysisReport | null>(null);

  useEffect(() => {
    fetch('/api/rooms')
      .then((r) => r.json())
      .then((d) => setRooms(d.rooms ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    async function load() {
      if (roomCode) {
        const res = await fetch(`/api/rooms/${roomCode}`);
        const d = await res.json();
        if (res.ok && d.room) {
          setRoomId(d.room.id);
          const part = d.myParticipant ?? d.participants?.[0];
          if (part) {
            setParticipantId(part.id);
            setSquadName(`${part.club_name} Tactical XI`);
            const mine = (d.purchases ?? [])
              .filter((p: { participant_id: string }) => p.participant_id === part.id)
              .map((p: { player: Player }) => p.player)
              .filter(Boolean);
            setAvailablePlayers(mine);

            const sqRes = await fetch(`/api/squads?room_id=${d.room.id}&participant_id=${part.id}`);
            const sqData = await sqRes.json();
            if (sqData.squad) {
              setFormation(sqData.squad.formation || '4-3-3');
              setTacticalStyle(sqData.squad.tactical_style || 'Balanced Possession');
              setStarters(sqData.squad.lineup?.starters ?? {});
              setBench(sqData.squad.lineup?.bench ?? []);
              setAnalysis(sqData.squad.ai_analysis ?? null);
              return;
            }
          }
        }
      }

      setRoomId(null);
      setParticipantId(null);
      const [pRes, gkRes, sqRes] = await Promise.all([
        fetch('/api/players?limit=48'),
        fetch('/api/players?position=GK&limit=8'),
        fetch('/api/squads'),
      ]);
      const [pData, gkData, sqData] = await Promise.all([pRes.json(), gkRes.json(), sqRes.json()]);
      const mergedMap = new Map<string, Player>();
      for (const p of [...(gkData.players ?? []), ...(pData.players ?? [])]) {
        mergedMap.set(p.id, p);
      }
      setAvailablePlayers(Array.from(mergedMap.values()));
      const saved = sqData.squads?.[0];
      if (saved) {
        setSquadName(saved.name);
        setFormation(saved.formation);
        setTacticalStyle(saved.tactical_style);
        setStarters(saved.lineup?.starters ?? {});
        setBench(saved.lineup?.bench ?? []);
        setAnalysis(saved.ai_analysis ?? null);
      }
    }
    load();
  }, [roomCode]);

  const playerMap = useMemo(() => new Map(availablePlayers.map((p) => [p.id, p])), [availablePlayers]);
  const formDef = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const assignedStarterIds = new Set(Object.values(starters).filter(Boolean) as string[]);

  function assignToSlot(slotKey: string, playerId: string) {
    setStarters((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(next)) {
        if (next[k] === playerId) next[k] = null;
      }
      next[slotKey] = playerId;
      return next;
    });
    setBench((prev) => prev.filter((id) => id !== playerId));
    setSelectedSlotKey(null);
  }

  function autoFillFormation() {
    const used = new Set<string>();
    const nextStarters: Record<string, string | null> = {};
    for (const slot of formDef.slots) {
      const natural = availablePlayers.find((p) => !used.has(p.id) && p.position === slot.role);
      const secondary = availablePlayers.find(
        (p) => !used.has(p.id) && p.secondary_positions?.includes(slot.label),
      );
      const fallback = availablePlayers.find((p) => !used.has(p.id));
      const pick = natural ?? secondary ?? fallback ?? null;
      if (pick) {
        used.add(pick.id);
        nextStarters[slot.key] = pick.id;
      } else {
        nextStarters[slot.key] = null;
      }
    }
    const nextBench = availablePlayers.find ? availablePlayers.filter((p) => !used.has(p.id)).slice(0, 7).map((p) => p.id) : [];
    setStarters(nextStarters);
    setBench(nextBench);
  }

  async function saveSquad() {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/squads', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          room_id: roomId,
          participant_id: participantId,
          name: squadName,
          formation,
          tactical_style: tacticalStyle,
          lineup: { starters, bench },
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not save squad');
      setStatusMsg('Squad formation and tactical setup saved to Supabase.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Sign in first to save squad');
    } finally {
      setSaving(false);
    }
  }

  async function runAiAnalysis() {
    setAnalyzing(true);
    setStatusMsg(null);
    try {
      const ids = [...new Set([...Object.values(starters).filter(Boolean), ...bench])] as string[];
      const res = await fetch('/api/ai/analyze-squad', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          player_ids: ids.length ? ids : availablePlayers.slice(0, 11).map((p) => p.id),
          formation,
          tactical_style: tacticalStyle,
          room_id: roomId,
          participant_id: participantId,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Analysis failed');
      setAnalysis(d.report);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'AI analysis error');
    } finally {
      setAnalyzing(false);
    }
  }

  function copyShareLink() {
    navigator.clipboard.writeText(window.location.href);
    setStatusMsg('Squad URL copied to clipboard!');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-300">
            <LayoutGrid className="h-3.5 w-3.5" />
            Tactical Formation &amp; Starting XI Builder
          </div>
          <h1 className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">{squadName}</h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Drag &amp; drop or click a pitch slot to place players. Strategic compatibility &amp; role depth — zero OVR.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={autoFillFormation}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            <Wand2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
            Auto-Fit Best XI          </button>
          <button
            type="button"
            onClick={saveSquad}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-500/25 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Squad'}
          </button>
          <button
            type="button"
            onClick={runAiAnalysis}
            disabled={analyzing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r i-from-amber-400 to-yellow-300 px-4 py-2 text-xs font-extrabold text-black shadow-sm"
          >
            <BrainCircuit className="h-3.5 w-3.5" />
            {analyzing ? 'Analyzing...' : 'AI Tactical Report'}
          </button>
          <button
            type="button"
            onClick={copyShareLink}
            className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:text-slate-900 dark:border-white/10 dark:bg-black/40 dark:text-zinc-300 dark:hover:text-white"
            aria-label="Share squad"
          >
            <Share2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          <Check className="h-4 w-4" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Controls Bar */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-zinc-400">Source Room / Pool</label>
          <select
            value={roomCode}
            onChange={(e) => {
              const val = e.target.value;
              router.push(val ? `/squad?room=${val}` : '/squad');
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
          >
            <option value="">Sandbox (Verified 660 Pool)</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.room_code}>
                {r.room_code} — {r.name} ({r.status})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-zinc-400">Squad Name</label>
          <input
            type="text"
            value={squadName}
            onChange={(e) => setSquadName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-zinc-400">Formation</label>
          <select
            value={formation}
            onChange={(e) => setFormation(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-amber-700 dark:border-white/10 dark:bg-black/60 dark:text-amber-300"
          >
            {Object.keys(FORMATIONS).map((f) => (
              <option key={f} value={f} className="bg-white text-slate-900 dark:bg-zinc-900 dark:text-white">
                {f} — {FORMATIONS[f].description}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-zinc-400">Tactical Identity</label>
          <select
            value={tacticalStyle}
            onChange={(e) => setTacticalStyle(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
          >
            <option className="bg-white text-slate-900 dark:bg-zinc-900 dark:text-white">Balanced Possession</option>
            <option className="bg-white text-slate-900 dark:bg-zinc-900 dark:text-white">High Gegenpress</option>
            <option className="bg-white text-slate-900 dark:bg-zinc-900 dark:text-white">Vertical Counter-Attack</option>
            <option className="bg-white text-slate-900 dark:bg-zinc-900 dark:text-white">Compact Low Block</option>
            <option className="bg-white text-slate-900 dark:bg-zinc-900 dark:text-white">Total Football Fluidity</option>
          </select>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Football Pitch Visualization */}
        <div className="lg:col-span-7">
          <div className="relative aspect-[4/5] w-full overflow-hidden rounded-3xl border-2 border-emerald-500/40 bg-gradient-to-b from-emerald-950 via-[#0a2d1e] to-emerald-950 shadow-2xl sm:aspect-[5/5]">
            <div className="pointer-events-none absolute inset-4 rounded-xl border border-white/25" />
            <div className="pointer-events-none absolute inset-x-4 top-1/2 h-px bg-white/25" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25" />
            <div className="pointer-events-none absolute left-1/2 top-4 h-20 w-44 -translate-x-1/2 border border-t-0 border-white/25" />
            <div className="pointer-events-none absolute bottom-4 left-1/2 h-20 w-44 -translate-x-1/2 border border-b-0 border-white/25" />

            {formDef.slots.map((slot) => {
              const pid = starters[slot.key];
              const player = pid ? playerMap.get(pid) : undefined;
              const isNatural = player ? player.position === slot.role : false;
              const isSelected = selectedSlotKey === slot.key;

              return (
                <div
                  key={slot.key}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragPlayerId) {
                      assignToSlot(slot.key, dragPlayerId);
                      setDragPlayerId(null);
                    }
                  }}
                  onClick={() => setSelectedSlotKey(isSelected ? null : slot.key)}
                  style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform hover:scale-105 ${
                    isSelected ? 'z-20 scale-110' : 'z-10'
                  }`}
                >
                  <div
                    className={`flex w-20 flex-col items-center rounded-xl border p-1.5 backdrop-blur-md sm:w-24 ${
                      isSelected
                        ? 'border-amber-300 bg-amber-500/25 shadow-[0_0_20px_rgba(245,158,11,0.5)]'
                        : player
                          ? isNatural
                            ? 'border-emerald-400/70 bg-black/75'
                            : 'border-amber-400/70 bg-black/75'
                          : 'border-dashed border-white/35 bg-black/50'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className={`rounded px-1.5 py-0.5 text-[9px] font-black ${POSITION_COLORS[slot.role]}`}>
                        {slot.label}
                      </span>
                      {player && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setStarters((prev) => ({ ...prev, [slot.key]: null }));
                          }}
                          title="Clear slot"
                          className="rounded p-0.5 text-zinc-400 hover:bg-white/15 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    {player ? (
                      <>
                        <p className="mt-1 w-full truncate text-center text-[11px] font-extrabold text-white">
                          {player.common_name.split(' ').slice(-1)[0]}
                        </p>
                        <span className={`text-[9px] font-semibold ${isNatural ? 'text-emerald-300' : 'text-amber-300'}`}>
                          {isNatural ? 'Natural Fit' : `Out (${player.position})`}
                        </span>
                      </>
                    ) : (
                      <p className="mt-1 text-[10px] font-semibold text-zinc-300">Assign</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Available Squad Pool + Bench + AI Diagnostic */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/95">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                {selectedSlotKey ? `Click a player to assign to ${selectedSlotKey.toUpperCase()}` : 'Available Club Pool (Drag or Click)'}
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">{availablePlayers.length} players</span>
            </div>

            <div className="grid max-h-[380px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {availablePlayers.map((p) => {
                const inXI = assignedStarterIds.has(p.id);
                return (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={() => setDragPlayerId(p.id)}
                    className={inXI ? 'opacity-45' : ''}
                  >
                    <PlayerCard
                      player={p}
                      compact
                      onSelect={() => {
                        if (selectedSlotKey) {
                          assignToSlot(selectedSlotKey, p.id);
                        } else {
                          const empty =
                            formDef.slots.find((s) => !starters[s.key] && s.role === p.position) ??
                            formDef.slots.find((s) => !starters[s.key]);
                          if (empty) assignToSlot(empty.key, p.id);
                          else setBench((prev) => (prev.includes(p.id) ? prev : [...prev, p.id]));
                        }
                      }}
                    />
                  </div>
                );
              })}
            </div>

            {bench.length > 0 && (
              <div className="mt-3 border-t border-slate-200 pt-3 dark:border-white/10">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Substitutes Bench ({bench.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {bench.map((bid) => {
                    const bp = playerMap.get(bid);
                    if (!bp) return null;
                    return (
                      <span
                        key={bid}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-800 dark:border-white/10 dark:bg-black/40 dark:text-zinc-200"
                      >
                        {bp.position} · {bp.common_name}
                        <button
                          type="button"
                          onClick={() => setBench((prev) => prev.filter((id) => id !== bid))}
                          className="ml-0.5 text-slate-400 hover:text-rose-500"
                          aria-label={`Remove ${bp.common_name} from bench`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {analysis && (
            <div className="space-y-3 rounded-2xl border border-amber-500/35 bg-white/95 p-4 shadow-sm dark:border-amber-400/30 dark:bg-[#0d111a]/95">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-amber-700 dark:text-amber-300">
                  <Sparkles className="h-4 w-4" />
                  AI Squad Diagnostic ({analysis.engine})
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-zinc-200">{analysis.executive_summary}</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {Object.entries(analysis.assessments).map(([dept, val]) => (
                  <div
                    key={dept}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-white/10 dark:bg-black/40"
                  >
                    <span className="text-[10px] uppercase text-slate-500 dark:text-zinc-400">{dept.replace('_', ' ')}</span>
                    <p className="font-extrabold text-slate-900 dark:text-white">{val.grade}</p>
                  </div>
                ))}
              </div>
              {analysis.missing_positions.length > 0 && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-300">
                  Missing: {analysis.missing_positions.join(' · ')}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SquadPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500 dark:text-zinc-400">Loading Squad Builder...</div>}>
      <SquadBuilderContent />
    </Suspense>
  );
}

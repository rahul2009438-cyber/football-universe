'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Bookmark,
  BrainCircuit,
  Check,
  Download,
  Gavel,
  LayoutGrid,
  Save,
  Share2,
  Sparkles,
  Trash2,
  Vault,
  Wand2,
  X,
} from 'lucide-react';
import { computeExplainableChemistry } from '@/lib/ai/chemistry-engine';
import { FORMATIONS, POSITION_COLORS } from '@/lib/constants';
import { PlayerCard } from '@/components/PlayerCard';
import { useThemeArt } from '@/components/ThemeArtProvider';
import type { Player, PurchaseRecord, SquadAnalysisReport, SquadRecord, TacticalPreset } from '@/types/football';

function SquadBuilderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomCode = searchParams.get('room')?.toUpperCase() ?? '';
  const { formatPrice } = useThemeArt();

  const [rooms, setRooms] = useState<{ id: string; room_code: string; name: string; status: string }[]>([]);
  const [formation, setFormation] = useState<string>('4-3-3');
  const [tacticalStyle, setTacticalStyle] = useState<string>('Balanced Possession');
  const [squadName, setSquadName] = useState<string>('Club Tactical XI');
  const [availablePlayers, setAvailablePlayers] = useState<Player[]>([]);
  const [starters, setStarters] = useState<Record<string, string | null>>({});
  const [bench, setBench] = useState<string[]>([]);
  const [reserves, setReserves] = useState<string[]>([]);
  const [presets, setPresets] = useState<TacticalPreset[]>([]);
  const [presetName, setPresetName] = useState('');
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>(null);
  const [dragPlayerId, setDragPlayerId] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [participantId, setParticipantId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [presentationMode, setPresentationMode] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<SquadAnalysisReport | null>(null);

  useEffect(() => {
    fetch('/api/rooms')
      .then((r) => r.json())
      .then((d) => setRooms(d.rooms ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    async function loadOwnedOnly() {
      setLoading(true);
      try {
        if (roomCode) {
          const res = await fetch(`/api/rooms/${roomCode}`);
          const d = await res.json();
          if (res.ok && d.room) {
            setRoomId(d.room.id);
            const part = d.myParticipant ?? null;
            const targetPart = part ?? d.participants?.[0] ?? null;
            if (targetPart) {
              setParticipantId(targetPart.id);
              setSquadName(`${targetPart.club_name} Vault Squad`);
              const owned = (d.purchases ?? [])
                .filter((p: { participant_id: string }) => p.participant_id === targetPart.id)
                .map((p: { player: Player }) => p.player)
                .filter(Boolean);
              setAvailablePlayers(owned);

              const sqRes = await fetch(`/api/squads?room_id=${d.room.id}&participant_id=${targetPart.id}`);
              const sqData = await sqRes.json();
              const sq: SquadRecord | null = sqData.squad ?? null;
              if (sq) {
                setFormation(sq.formation || '4-3-3');
                setTacticalStyle(sq.tactical_style || 'Balanced Possession');
                setStarters(sq.lineup?.starters ?? {});
                setBench(sq.lineup?.bench ?? []);
                setReserves(sq.lineup?.reserves ?? []);
                setPresets(sq.tactical_presets ?? []);
                setAnalysis(sq.ai_analysis ?? null);
              } else {
                setStarters({});
                setBench([]);
                setReserves([]);
                setPresets([]);
                setAnalysis(null);
              }
              return;
            }
          }
        }

        // Strict Personal Club Vault ONLY (Zero Universal First XI & zero unpurchased pool players)
        setRoomId(null);
        setParticipantId(null);
        const [vRes, sqRes] = await Promise.all([fetch('/api/vault'), fetch('/api/squads')]);
        const [vData, sqData] = await Promise.all([vRes.json(), sqRes.json()]);

        const vaultMap = new Map<string, Player>();
        for (const pur of (vData.allPurchases ?? []) as (PurchaseRecord & { player?: Player })[]) {
          if (pur.player) vaultMap.set(pur.player.id, pur.player);
        }
        const ownedList = Array.from(vaultMap.values());
        setAvailablePlayers(ownedList);

        const defaultClubName = vData.identity?.custom_name ?? vData.vaults?.[0]?.participant?.club_name;
        setSquadName(defaultClubName ? `${defaultClubName} Squad` : 'My Club Vault Squad');

        const saved: SquadRecord | undefined = (sqData.squads ?? []).find((s: SquadRecord) => !s.room_id) ?? sqData.squads?.[0];
        if (saved) {
          setSquadName(saved.name);
          setFormation(saved.formation);
          setTacticalStyle(saved.tactical_style);
          const ownedSet = new Set(ownedList.map((p) => p.id));
          const cleanStarters: Record<string, string | null> = {};
          for (const [k, pid] of Object.entries(saved.lineup?.starters ?? {})) {
            cleanStarters[k] = pid && ownedSet.has(pid) ? pid : null;
          }
          setStarters(cleanStarters);
          setBench((saved.lineup?.bench ?? []).filter((id) => ownedSet.has(id)));
          setReserves((saved.lineup?.reserves ?? []).filter((id) => ownedSet.has(id)));
          setPresets(saved.tactical_presets ?? []);
          setAnalysis(saved.ai_analysis ?? null);
        } else {
          setStarters({});
          setBench([]);
          setReserves([]);
          setPresets([]);
          setAnalysis(null);
        }
      } finally {
        setLoading(false);
      }
    }
    loadOwnedOnly();
  }, [roomCode]);

  const playerMap = useMemo(() => new Map(availablePlayers.map((p) => [p.id, p])), [availablePlayers]);
  const formDef = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const assignedStarterIds = new Set(Object.values(starters).filter(Boolean) as string[]);
  const liveChemistry = useMemo(
    () => computeExplainableChemistry(availablePlayers, formation || '4-3-3'),
    [availablePlayers, formation],
  );

  function assignToSlot(slotKey: string, playerId: string) {
    if (!playerMap.has(playerId)) return;
    setStarters((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(next)) {
        if (next[k] === playerId) next[k] = null;
      }
      next[slotKey] = playerId;
      return next;
    });
    setBench((prev) => prev.filter((id) => id !== playerId));
    setReserves((prev) => prev.filter((id) => id !== playerId));
    setSelectedSlotKey(null);
  }

  function autoFillFormation() {
    if (availablePlayers.length === 0) return;
    const used = new Set<string>();
    const nextStarters: Record<string, string | null> = {};
    for (const slot of formDef.slots) {
      const natural = availablePlayers.find((p) => !used.has(p.id) && p.position === slot.role);
      const secondary = availablePlayers.find((p) => !used.has(p.id) && p.secondary_positions?.includes(slot.label));
      const fallback = availablePlayers.find((p) => !used.has(p.id));
      const pick = natural ?? secondary ?? fallback ?? null;
      if (pick) {
        used.add(pick.id);
        nextStarters[slot.key] = pick.id;
      } else {
        nextStarters[slot.key] = null;
      }
    }
    const remaining = availablePlayers.filter((p) => !used.has(p.id));
    setStarters(nextStarters);
    setBench(remaining.slice(0, 7).map((p) => p.id));
    setReserves(remaining.slice(7).map((p) => p.id));
  }

  async function saveSquad(nextPresets = presets) {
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
          lineup: { starters, bench, reserves },
          tactical_presets: nextPresets,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not save squad');
      setStatusMsg('Owned Club Squad & tactical presets saved to Supabase.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Sign in first to save squad');
    } finally {
      setSaving(false);
    }
  }

  function handleSavePreset() {
    const label = presetName.trim() || `${formation} ${tacticalStyle.split(' ')[0]}`;
    const np: TacticalPreset = {
      id: `${Date.now()}`,
      name: label,
      formation,
      tactical_style: tacticalStyle,
      lineup: { starters: { ...starters }, bench: [...bench], reserves: [...reserves] },
      updated_at: new Date().toISOString(),
    };
    const next = [np, ...presets].slice(0, 12);
    setPresets(next);
    setPresetName('');
    saveSquad(next);
  }

  function handleLoadPreset(pr: TacticalPreset) {
    setFormation(pr.formation);
    setTacticalStyle(pr.tactical_style);
    setStarters(pr.lineup.starters ?? {});
    setBench(pr.lineup.bench ?? []);
    setReserves(pr.lineup.reserves ?? []);
    setStatusMsg(`Loaded tactical preset "${pr.name}".`);
  }

  async function runAiAnalysis() {
    if (availablePlayers.length === 0) {
      setStatusMsg('Purchase players in a live auction first before running AI analysis.');
      return;
    }
    setAnalyzing(true);
    setStatusMsg(null);
    try {
      const ids = [...new Set([...Object.values(starters).filter(Boolean), ...bench, ...reserves])] as string[];
      const res = await fetch('/api/ai/analyze-squad', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          player_ids: ids.length ? ids : availablePlayers.map((p) => p.id),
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

  function exportSquadPng() {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#071c13';
    ctx.fillRect(0, 0, 960, 640);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 70, 888, 534);
    ctx.beginPath();
    ctx.moveTo(36, 337);
    ctx.lineTo(924, 337);
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${squadName} · ${formation} (${tacticalStyle}) · ZERO OVR`, 36, 44);

    for (const slot of formDef.slots) {
      const pid = starters[slot.key];
      const pl = pid ? playerMap.get(pid) : null;
      const px = 36 + (slot.x / 100) * 888;
      const py = 70 + (slot.y / 100) * 534;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(px - 62, py - 24, 124, 48, 10);
      ctx.fill();
      ctx.strokeStyle = pl ? '#34d399' : '#64748b';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(slot.label, px, py - 7);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(pl ? pl.common_name.slice(0, 15) : 'Empty Slot', px, py + 12);
    }

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${squadName.replace(/\s+/g, '-').toLowerCase()}-${formation}.png`;
    a.click();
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
            Owned Club Vault Only · Zero Universal First XI
          </div>
          <h1 className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">{squadName}</h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Arrange exclusively the players purchased by your club. Starting XI, Bench (7), Reserves &amp; Saved Presets — zero OVR.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={autoFillFormation}
            disabled={availablePlayers.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-40 dark:border-white/15 dark:bg-white/5 dark:text-white"
          >
            <Wand2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
            Auto-Fit Vault XI
          </button>
          <button
            type="button"
            onClick={() => saveSquad()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-500/25 dark:bg-emerald-500/20 dark:text-emerald-200"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Squad'}
          </button>
          <button
            type="button"
            onClick={runAiAnalysis}
            disabled={analyzing || availablePlayers.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2 text-xs font-extrabold text-black shadow-sm disabled:opacity-40"
          >
            <BrainCircuit className="h-3.5 w-3.5" />
            {analyzing ? 'Analyzing...' : 'AI Tactical Report'}
          </button>
          <button
            type="button"
            onClick={() => setPresentationMode((v) => !v)}
            disabled={availablePlayers.length === 0}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold disabled:opacity-40 ${
              presentationMode
                ? 'border-amber-400 bg-amber-400 text-black'
                : 'border-purple-400/40 bg-purple-500/15 text-purple-700 dark:text-purple-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> {presentationMode ? 'Exit Showcase' : 'Presentation Mode'}
          </button>
          <button
            type="button"
            onClick={exportSquadPng}
            disabled={availablePlayers.length === 0}
            title="Export PNG Pitch Sheet"
            className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-700 disabled:opacity-40 dark:text-sky-200"
          >
            <Download className="h-3.5 w-3.5" /> Export PNG
          </button>
          <button
            type="button"
            onClick={copyShareLink}
            className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 dark:border-white/10 dark:bg-black/40 dark:text-zinc-300"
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
          <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-zinc-400">Club Vault Source</label>
          <select
            value={roomCode}
            onChange={(e) => {
              const val = e.target.value;
              router.push(val ? `/squad?room=${val}` : '/squad');
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
          >
            <option value="">All My Purchased Vault Signings</option>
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
            <option>Balanced Possession</option>
            <option>High Gegenpress</option>
            <option>Vertical Counter-Attack</option>
            <option>Compact Low Block</option>
            <option>Total Football Fluidity</option>
          </select>
        </div>
      </div>

      {/* Empty Owned Vault Guard */}
      {!loading && availablePlayers.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-amber-500/40 bg-white/95 p-12 text-center dark:bg-[#0d111a]/95">
          <Vault className="mx-auto mb-3 h-10 w-10 text-amber-400" />
          <h2 className="text-lg font-black text-slate-900 dark:text-white">No Purchased Players in This Club Vault</h2>
          <p className="mx-auto mt-1.5 max-w-lg text-xs text-slate-600 dark:text-zinc-400">
            Football Universe enforces strict club ownership: no Universal First XI or unpurchased players are shown here. Win players inside an auction room first and they will automatically enter your vault.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/auction" className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-black">
              <Gavel className="h-4 w-4" /> Enter Live Auction
            </Link>
            <Link href="/vault" className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 dark:border-white/15 dark:bg-white/5 dark:text-white">
              <Vault className="h-4 w-4" /> Inspect Room Vaults
            </Link>
          </div>
        </div>
      ) : presentationMode ? (
        <div className="rounded-3xl border-2 border-amber-500/40 bg-gradient-to-br from-slate-950 via-[#071c13] to-slate-950 p-6 text-white shadow-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <span className="rounded-full bg-amber-400/20 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-300">
                SQUAD PRESENTATION SHOWCASE · ZERO OVR
              </span>
              <h2 className="mt-1 text-2xl font-black">{squadName}</h2>
              <p className="text-xs text-emerald-300 font-semibold">
                {formation} ({tacticalStyle}) · {assignedStarterIds.size}/11 Starters Placed · {liveChemistry.totalLinks} Verified Chemistry Links
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={exportSquadPng}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-black"
              >
                <Download className="h-3.5 w-3.5" /> Save Match Sheet PNG
              </button>
              <button
                type="button"
                onClick={() => setPresentationMode(false)}
                className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white"
              >
                Back to Editor
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12 items-start">
            <div className="lg:col-span-8 relative aspect-[5/4] w-full overflow-hidden rounded-2xl border border-emerald-400/40 bg-gradient-to-b from-emerald-950 via-[#0a2d1e] to-emerald-950">
              <div className="pointer-events-none absolute inset-4 rounded-xl border border-white/25" />
              <div className="pointer-events-none absolute inset-x-4 top-1/2 h-px bg-white/25" />
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25" />
              {formDef.slots.map((slot) => {
                const pid = starters[slot.key];
                const player = pid ? playerMap.get(pid) : undefined;
                return (
                  <div
                    key={slot.key}
                    style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                  >
                    <div className="flex w-24 flex-col items-center rounded-xl border border-amber-400/60 bg-black/80 p-2 text-center shadow-xl">
                      <span className={`rounded px-1.5 py-0.5 text-[9px] font-black ${POSITION_COLORS[slot.role]}`}>
                        {slot.label}
                      </span>
                      <p className="mt-1 w-full truncate text-xs font-black text-white">
                        {player ? player.common_name : 'Open Slot'}
                      </p>
                      {player && (
                        <span className="truncate w-full text-[9px] text-zinc-400">{player.club_name}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="lg:col-span-4 space-y-3 text-xs">
              <div className="rounded-2xl border border-white/10 bg-black/40 p-4 space-y-2">
                <p className="text-[11px] font-bold uppercase text-amber-300">Explainable Chemistry Links</p>
                <p className="text-zinc-300">{liveChemistry.formula_explanation}</p>
                <div className="space-y-1 pt-1">
                  {liveChemistry.allLinks.slice(0, 5).map((lk, idx) => (
                    <div key={idx} className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px]">
                      <strong className="uppercase text-emerald-300">{lk.type}: {lk.label}</strong>
                      <div className="text-zinc-400">{lk.players.join(', ')}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/40 p-4 space-y-1.5">
                <p className="text-[11px] font-bold uppercase text-sky-300">Substitutes &amp; Impact Options</p>
                {bench.length === 0 ? (
                  <p className="text-zinc-400">Assign up to 7 owned substitutes in Editor mode.</p>
                ) : (
                  bench.map((bid) => {
                    const bp = playerMap.get(bid);
                    return bp ? (
                      <div key={bid} className="flex justify-between text-zinc-200">
                        <span>{bp.position} · {bp.common_name}</span>
                        <span className="text-zinc-400">{bp.club_name}</span>
                      </div>
                    ) : null;
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Pitch */}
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
                        <p className="mt-1 text-[10px] font-semibold text-zinc-300">Owned Only</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Owned Vault Pool, Bench, Reserves, Presets & AI Report */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/95">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                  {selectedSlotKey ? `Assign Owned Player to ${selectedSlotKey.toUpperCase()}` : 'Owned Club Vault Pool'}
                </h2>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">{availablePlayers.length} owned</span>
              </div>

              <div className="grid max-h-[340px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {availablePlayers.map((p) => {
                  const inXI = assignedStarterIds.has(p.id);
                  return (
                    <div key={p.id} draggable onDragStart={() => setDragPlayerId(p.id)} className={inXI ? 'opacity-45' : ''}>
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
                            else if (bench.length < 7 && !bench.includes(p.id)) setBench((prev) => [...prev, p.id]);
                            else if (!reserves.includes(p.id)) setReserves((prev) => [...prev, p.id]);
                          }
                        }}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Substitutes Bench */}
              <div className="mt-3 border-t border-slate-200 pt-3 dark:border-white/10">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Substitutes Bench ({bench.length}/7)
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
                        {bp.position} · {bp.common_name} · {formatPrice(bp.base_auction_value)}
                        <button
                          type="button"
                          onClick={() => setBench((prev) => prev.filter((id) => id !== bid))}
                          className="ml-0.5 text-slate-400 hover:text-rose-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                  {bench.length === 0 && <span className="text-[11px] text-slate-400">None assigned to bench yet.</span>}
                </div>
              </div>

              {/* Reserve Players */}
              <div className="mt-3 border-t border-slate-200 pt-3 dark:border-white/10">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Reserve Squad ({reserves.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {reserves.map((rid) => {
                    const rp = playerMap.get(rid);
                    if (!rp) return null;
                    return (
                      <span
                        key={rid}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-700 dark:border-white/10 dark:bg-black/40 dark:text-zinc-300"
                      >
                        {rp.position} · {rp.common_name}
                        <button
                          type="button"
                          onClick={() => setReserves((prev) => prev.filter((id) => id !== rid))}
                          className="ml-0.5 text-slate-400 hover:text-rose-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                  {reserves.length === 0 && <span className="text-[11px] text-slate-400">Overflow owned players land here.</span>}
                </div>
              </div>
            </div>

            {/* Saved Tactical Presets */}
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white/95 p-4 text-xs shadow-sm dark:border-white/10 dark:bg-[#0d111a]">
              <p className="flex items-center gap-1.5 font-extrabold text-slate-900 dark:text-white">
                <Bookmark className="h-3.5 w-3.5 text-amber-500" /> Saved Tactical Presets ({presets.length})
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Preset name (e.g. UCL Counter 4-2-3-1)..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
                />
                <button type="button" onClick={handleSavePreset} className="rounded-xl bg-sky-500 px-3 py-1.5 font-extrabold text-black">
                  Save Preset
                </button>
              </div>
              {presets.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((pr) => (
                    <div
                      key={pr.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-800 dark:border-white/10 dark:bg-black/50 dark:text-zinc-200"
                    >
                      <button type="button" onClick={() => handleLoadPreset(pr)} className="hover:text-amber-500">
                        {pr.name} ({pr.formation})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = presets.filter((x) => x.id !== pr.id);
                          setPresets(next);
                          saveSquad(next);
                        }}
                        className="text-rose-500"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Explainable Chemistry Insights & Bench Optimization */}
            <div className="space-y-2.5 rounded-2xl border border-emerald-500/30 bg-white/95 p-4 text-xs shadow-sm dark:border-emerald-400/25 dark:bg-[#0d111a]">
              <div className="flex items-center justify-between">
                <p className="font-extrabold text-emerald-700 dark:text-emerald-300">
                  Explainable Squad Chemistry ({liveChemistry.totalLinks} verified links)
                </p>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  {liveChemistry.positionCoverageRatio}% XI Fit
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">{liveChemistry.formula_explanation}</p>
              {liveChemistry.allLinks.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {liveChemistry.allLinks.slice(0, 6).map((lk, i) => (
                    <span
                      key={i}
                      className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200"
                    >
                      {lk.type.toUpperCase()}: {lk.label} ({lk.players.length})
                    </span>
                  ))}
                </div>
              )}
              {liveChemistry.benchOptimization.length > 0 && (
                <div className="border-t border-slate-200 pt-2 dark:border-white/10 space-y-1">
                  <p className="text-[10px] font-bold uppercase text-sky-600 dark:text-sky-300">Bench Optimization Notes</p>
                  {liveChemistry.benchOptimization.slice(0, 3).map((b) => (
                    <p key={b.playerId} className="text-[11px] text-slate-600 dark:text-zinc-300">
                      <strong>{b.playerName}</strong> ({b.role}): {b.reason}
                    </p>
                  ))}
                </div>
              )}
            </div>

            {analysis && (
              <div className="space-y-3 rounded-2xl border border-amber-500/35 bg-white/95 p-4 shadow-sm dark:border-amber-400/30 dark:bg-[#0d111a]/95">
                <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-amber-700 dark:text-amber-300">
                  <Sparkles className="h-4 w-4" /> AI Squad Diagnostic ({analysis.engine})
                </h3>
                <p className="text-xs leading-relaxed text-slate-700 dark:text-zinc-200">{analysis.executive_summary}</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {Object.entries(analysis.assessments).map(([dept, val]) => (
                    <div key={dept} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-white/10 dark:bg-black/40">
                      <span className="text-[10px] uppercase text-slate-500 dark:text-zinc-400">{dept.replace('_', ' ')}</span>
                      <p className="font-extrabold text-slate-900 dark:text-white">{val.grade}</p>
                    </div>
                  ))}
                </div>
                {analysis.missing_positions.length > 0 && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-300">Missing: {analysis.missing_positions.join(' · ')}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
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

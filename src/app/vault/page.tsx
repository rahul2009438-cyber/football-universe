'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRightLeft,
  Award,
  BarChart3,
  Calculator,
  CheckCircle2,
  Download,
  ExternalLink,
  Gavel,
  Search,
  Share2,
  Shield,
  Users,
  Vault,
} from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { PlayerCard } from '@/components/PlayerCard';
import { useThemeArt } from '@/components/ThemeArtProvider';
import type { Club, Player, Position, PurchaseRecord, RoomParticipant } from '@/types/football';

interface VaultEntry {
  participant: RoomParticipant;
  room: { id: string; room_code: string; name: string; status: string; mode: string; config: { squad_size?: number; min_gk?: number; min_def?: number; min_mid?: number; min_fwd?: number } } | null;
  purchases: (PurchaseRecord & { player?: Player })[];
  stats: {
    count: number;
    totalSpent: number;
    remainingBudget: number;
    startingBudget: number;
    avgPrice: number;
    highestPurchase: number;
    lowestPurchase: number;
  };
}

function VaultContent() {
  const { formatPrice, formatExact, currency } = useThemeArt();
  const [tab, setTab] = useState<'my_vault' | 'room_dashboard' | 'ownership' | 'planner'>('my_vault');
  const [vaults, setVaults] = useState<VaultEntry[]>([]);
  const [selectedRoomCode, setSelectedRoomCode] = useState<string>('');
  const [roomsList, setRoomsList] = useState<{ id: string; room_code: string; name: string; status: string }[]>([]);
  const [roomData, setRoomData] = useState<{ participants: RoomParticipant[]; purchases: (PurchaseRecord & { player?: Player })[]; room?: { name: string; room_code: string; config?: { squad_size?: number } } } | null>(null);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [compareSlotA, setCompareSlotA] = useState<string>('');
  const [compareSlotB, setCompareSlotB] = useState<string>('');

  // Ownership search
  const [ownershipQ, setOwnershipQ] = useState('');
  const [ownershipRows, setOwnershipRows] = useState<
    { purchase_id: string; price: number; room_code: string; room_name: string; club_name: string; manager_name: string; is_ai: boolean; player: { id: string; common_name: string; position: string } }[]
  >([]);

  // Smart Budget Planner allocations (% of starting budget)
  const [planBudgetEurM, setPlanBudgetEurM] = useState(750);
  const [alloc, setAlloc] = useState({ GK: 10, DEF: 30, MID: 30, FWD: 25, BENCH: 5 });
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramRoom = params.get('room')?.toUpperCase() ?? '';
    if (paramRoom) {
      setSelectedRoomCode(paramRoom);
      setTab('room_dashboard');
    }

    Promise.all([
      fetch('/api/vault').then((r) => r.json()),
      fetch('/api/rooms').then((r) => r.json()),
      fetch('/api/clubs').then((r) => r.json()),
    ])
      .then(([vData, rData, cData]) => {
        setVaults(vData.vaults ?? []);
        setUserId(vData.profile?.id ?? null);
        const rms = rData.rooms ?? [];
        setRoomsList(rms);
        if (!paramRoom && rms.length > 0) setSelectedRoomCode(rms[0].room_code);
        setClubs(cData.clubs ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedRoomCode) return;
    fetch(`/api/vault?room_code=${encodeURIComponent(selectedRoomCode)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.participants) {
          setRoomData(d);
          if (d.participants.length >= 2) {
            setCompareSlotA(d.participants[0].id);
            setCompareSlotB(d.participants[1].id);
          }
        }
      })
      .catch(() => {});
  }, [selectedRoomCode]);

  async function searchOwnership(e: React.FormEvent) {
    e.preventDefault();
    if (ownershipQ.trim().length < 2) return;
    const res = await fetch(`/api/vault?ownership_q=${encodeURIComponent(ownershipQ.trim())}`);
    const d = await res.json();
    setOwnershipRows(d.ownershipResults ?? []);
  }

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const [activeVaultIdx, setActiveVaultIdx] = useState(0);
  const currentVault = vaults[activeVaultIdx] ?? null;

  function summarizePositions(list: (PurchaseRecord & { player?: Player })[]) {
    const counts: Record<Position, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
    for (const p of list) {
      if (p.player?.position) counts[p.player.position] += 1;
    }
    return counts;
  }

  function exportLedgerJson(entry: VaultEntry) {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            club: entry.participant.club_name,
            manager: entry.participant.manager_name,
            room: entry.room?.room_code,
            display_currency: currency,
            stats: entry.stats,
            purchases: entry.purchases.map((p) => ({
              lot: p.lot_number,
              player: p.player?.common_name ?? p.player_id,
              position: p.player?.position,
              price_eur_m: p.price,
              display_price: formatPrice(p.price),
              purchased_at: p.purchased_at,
            })),
          },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${entry.participant.club_name.replace(/\s+/g, '-').toLowerCase()}-vault.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-300">
            <Vault className="h-3.5 w-3.5" />
            Verified Purchases Only · Transfer Ledger · Club Financial Dashboard
          </div>
          <h1 className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl dark:text-white">
            Club Vault &amp; Financial Center
          </h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Every confirmed auction signing enters only the winning club&apos;s private vault — zero pre-populated Universal First XI.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-black/40">
          {[
            { id: 'my_vault', label: 'My Club Vault', icon: Vault },
            { id: 'room_dashboard', label: 'Room Squads & Compare', icon: ArrowRightLeft },
            { id: 'ownership', label: 'Ownership Search', icon: Search },
            { id: 'planner', label: 'Budget Planner', icon: Calculator },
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
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'my_vault' && (
        <div className="space-y-6">
          {loading ? (
            <div className="py-12 text-center text-sm text-zinc-400">Loading your Club Vaults...</div>
          ) : vaults.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-amber-500/40 bg-white/90 p-10 text-center dark:bg-[#0d111a]/90">
              <Vault className="mx-auto mb-3 h-10 w-10 text-amber-400" />
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Your Club Vault is Empty</h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 dark:text-zinc-400">
                No players appear in a club vault until you sign in and win them inside a live auction room.
              </p>
              <Link
                href="/auction"
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-black"
              >
                <Gavel className="h-4 w-4" /> Enter Live Auction
              </Link>
            </div>
          ) : (
            <>
              {/* Room selector across manager's auctions */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-4 dark:border-white/10 dark:bg-[#0d111a]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-600 dark:text-zinc-400">Auction Room Vault:</span>
                  <select
                    value={activeVaultIdx}
                    onChange={(e) => setActiveVaultIdx(Number(e.target.value))}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
                  >
                    {vaults.map((v, idx) => (
                      <option key={v.participant.id} value={idx}>
                        {v.participant.club_name} · #{v.room?.room_code} ({v.purchases.length} signed)
                      </option>
                    ))}
                  </select>
                </div>

                {currentVault && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/squad?room=${currentVault.room?.room_code ?? ''}`}
                      className="rounded-xl bg-emerald-400 px-3.5 py-1.5 text-xs font-extrabold text-black"
                    >
                      Open in Squad Builder →
                    </Link>
                    <button
                      type="button"
                      onClick={() => exportLedgerJson(currentVault)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 dark:border-white/15 dark:bg-white/5 dark:text-white"
                    >
                      <Download className="h-3.5 w-3.5" /> Export Ledger
                    </button>
                    {userId && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(`${window.location.origin}/club/share/${userId}`);
                          setCopiedMsg('Shareable club profile URL copied!');
                          setTimeout(() => setCopiedMsg(null), 2500);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-700 dark:text-sky-200"
                      >
                        <Share2 className="h-3.5 w-3.5" /> Share Profile
                      </button>
                    )}
                  </div>
                )}
              </div>

              {copiedMsg && <p className="text-xs font-bold text-emerald-500">{copiedMsg}</p>}

              {currentVault && (() => {
                const posCounts = summarizePositions(currentVault.purchases);
                const reqs: [Position, number][] = [
                  ['GK', currentVault.room?.config?.min_gk ?? 1],
                  ['DEF', currentVault.room?.config?.min_def ?? 4],
                  ['MID', currentVault.room?.config?.min_mid ?? 3],
                  ['FWD', currentVault.room?.config?.min_fwd ?? 3],
                ];
                const clubObj = currentVault.participant.club_id ? clubMap.get(currentVault.participant.club_id) : undefined;
                const cap = currentVault.room?.config?.squad_size ?? 15;

                return (
                  <>
                    {/* Financial Dashboard */}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                      <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 dark:border-white/10 dark:bg-[#0d111a]">
                        <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-zinc-400">Initial Budget</p>
                        <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">{formatPrice(currentVault.stats.startingBudget)}</p>
                        <p className="text-[10px] text-slate-400">{formatExact(currentVault.stats.startingBudget)}</p>
                      </div>
                      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                        <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Remaining</p>
                        <p className="mt-1 text-lg font-black text-emerald-800 dark:text-emerald-200">{formatPrice(currentVault.stats.remainingBudget)}</p>
                        <p className="text-[10px] text-emerald-700/80 dark:text-emerald-300/70">€{currentVault.stats.remainingBudget}M Base</p>
                      </div>
                      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
                        <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">Total Spending</p>
                        <p className="mt-1 text-lg font-black text-amber-800 dark:text-amber-200">{formatPrice(currentVault.stats.totalSpent)}</p>
                        <p className="text-[10px] text-amber-700/80 dark:text-amber-300/70">{currentVault.stats.count} / {cap} signed</p>
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 dark:border-white/10 dark:bg-[#0d111a]">
                        <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-zinc-400">Average Price</p>
                        <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">{formatPrice(currentVault.stats.avgPrice)}</p>
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 dark:border-white/10 dark:bg-[#0d111a]">
                        <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-zinc-400">Highest Signing</p>
                        <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">{formatPrice(currentVault.stats.highestPurchase)}</p>
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 dark:border-white/10 dark:bg-[#0d111a]">
                        <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-zinc-400">Lowest Signing</p>
                        <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">{formatPrice(currentVault.stats.lowestPurchase)}</p>
                      </div>
                    </div>

                    {/* Club Requirements & Squad Completion */}
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white/95 p-4 dark:border-white/10 dark:bg-[#0d111a]">
                      <div className="flex items-center gap-3">
                        <ClubCrest club={clubObj} fallbackName={currentVault.participant.club_name} size="md" />
                        <div>
                          <p className="text-sm font-extrabold text-slate-900 dark:text-white">{currentVault.participant.club_name}</p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400">
                            Positional Coverage: GK {posCounts.GK} · DEF {posCounts.DEF} · MID {posCounts.MID} · FWD {posCounts.FWD}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {reqs.map(([pos, need]) => {
                          const met = posCounts[pos] >= need;
                          return (
                            <span
                              key={pos}
                              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold ${
                                met
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200'
                                  : 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                              }`}
                            >
                              {met && <CheckCircle2 className="h-3 w-3" />}
                              {pos}: {posCounts[pos]}/{need}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* Vault Purchased Players Grid */}
                    {currentVault.purchases.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-white/15 dark:text-zinc-400">
                        No signings completed in room #{currentVault.room?.room_code} yet.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          {currentVault.purchases.map(
                            (pur) =>
                              pur.player && (
                                <div key={pur.id} className="space-y-1">
                                  <PlayerCard player={pur.player} pricePaid={pur.price} />
                                  <div className="flex items-center justify-between px-1 text-[10px] text-slate-500 dark:text-zinc-400">
                                    <span>Lot #{pur.lot_number} · Owned ({currentVault.participant.club_name})</span>
                                    <span>{new Date(pur.purchased_at).toLocaleDateString()}</span>
                                  </div>
                                </div>
                              ),
                          )}
                        </div>

                        {/* Transfer Ledger Table */}
                        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white/95 p-4 dark:border-white/10 dark:bg-[#0d111a]">
                          <h3 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                            Transfer Ledger (Confirmed Vault Entries)
                          </h3>
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-200 text-[10px] uppercase text-slate-500 dark:border-white/10 dark:text-zinc-400">
                              <tr>
                                <th className="py-2 pr-3">Lot</th>
                                <th className="py-2 pr-3">Player</th>
                                <th className="py-2 pr-3">Pos</th>
                                <th className="py-2 pr-3">Price ({currency})</th>
                                <th className="py-2 pr-3">Base EUR</th>
                                <th className="py-2">Timestamp</th>
                              </tr>
                            </thead>
                            <tbody>
                              {currentVault.purchases.map((pur) => (
                                <tr key={pur.id} className="border-b border-slate-100 dark:border-white/5">
                                  <td className="py-2 pr-3 font-mono">#{pur.lot_number}</td>
                                  <td className="py-2 pr-3 font-bold text-slate-900 dark:text-white">{pur.player?.common_name ?? pur.player_id}</td>
                                  <td className="py-2 pr-3">{pur.player?.position ?? '—'}</td>
                                  <td className="py-2 pr-3 font-mono font-bold text-amber-600 dark:text-amber-300">{formatPrice(pur.price)}</td>
                                  <td className="py-2 pr-3 font-mono text-slate-500">€{pur.price}M</td>
                                  <td className="py-2 text-slate-500">{new Date(pur.purchased_at).toLocaleString()}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </>
          )}
        </div>
      )}

      {tab === 'room_dashboard' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-4 dark:border-white/10 dark:bg-[#0d111a]">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-sky-500" />
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">Inspect All 10 Clubs in Room:</span>
            </div>
            <select
              value={selectedRoomCode}
              onChange={(e) => setSelectedRoomCode(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
            >
              {roomsList.map((r) => (
                <option key={r.id} value={r.room_code}>
                  #{r.room_code} — {r.name} ({r.status})
                </option>
              ))}
            </select>
          </div>

          {roomData && (
            <>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
                {roomData.participants.map((p) => {
                  const mine = roomData.purchases.filter((x) => x.participant_id === p.id);
                  const pos = summarizePositions(mine);
                  const missing = (['GK', 'DEF', 'MID', 'FWD'] as Position[]).filter((k) => pos[k] === 0);
                  const club = p.club_id ? clubMap.get(p.club_id) : undefined;
                  return (
                    <div key={p.id} className="rounded-2xl border border-slate-200 bg-white/95 p-3.5 text-xs dark:border-white/10 dark:bg-[#0d111a]">
                      <div className="flex items-center gap-2">
                        <ClubCrest club={club} fallbackName={p.club_name} colors={p.club_colors} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-extrabold text-slate-900 dark:text-white">{p.club_name}</p>
                          <p className="truncate text-[10px] text-slate-500">{p.is_ai ? p.ai_personality : p.manager_name}</p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex justify-between font-mono text-[11px]">
                        <span>{mine.length} signed</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-300">{formatPrice(p.budget_remaining)}</span>
                      </div>
                      <p className="mt-1 text-[10px] text-slate-500 dark:text-zinc-400">
                        GK {pos.GK} · DEF {pos.DEF} · MID {pos.MID} · FWD {pos.FWD}
                      </p>
                      <p className="mt-1 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                        {missing.length ? `Missing: ${missing.join(', ')}` : 'Core Spine Covered'}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Side-by-Side Club Comparison (Descriptive, Zero OVR, No Match Guarantee) */}
              <div className="space-y-4 rounded-2xl border border-purple-500/30 bg-white/95 p-5 dark:bg-[#0d111a]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                    <BarChart3 className="h-4 w-4 text-purple-500" />
                    Side-by-Side Club Vault Comparison (Zero OVR)
                  </h2>
                  <Link href="/ai-manager" className="inline-flex items-center gap-1 text-xs font-bold text-sky-600 underline dark:text-sky-300">
                    Deep AI Analysis <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {[
                    { slotId: compareSlotA, setSlot: setCompareSlotA, label: 'Club A' },
                    { slotId: compareSlotB, setSlot: setCompareSlotB, label: 'Club B' },
                  ].map((side) => {
                    const part = roomData.participants.find((x) => x.id === side.slotId);
                    const mine = part ? roomData.purchases.filter((x) => x.participant_id === part.id) : [];
                    const pos = summarizePositions(mine);
                    const spent = mine.reduce((s, x) => s + x.price, 0);
                    return (
                      <div key={side.label} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-black/40">
                        <select
                          value={side.slotId}
                          onChange={(e) => side.setSlot(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 dark:border-white/10 dark:bg-black/70 dark:text-white"
                        >
                          {roomData.participants.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.club_name} ({p.manager_name})
                            </option>
                          ))}
                        </select>
                        {part && (
                          <div className="space-y-1.5 text-xs">
                            <p className="font-bold text-slate-800 dark:text-zinc-200">
                              Signings: {mine.length} · Spent: {formatPrice(spent)} · Left: {formatPrice(part.budget_remaining)}
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                              Attack ({pos.FWD}) · Midfield ({pos.MID}) · Defence ({pos.DEF}) · GK ({pos.GK}) · Bench Depth ({Math.max(0, mine.length - 11)})
                            </p>
                            <div className="flex flex-wrap gap-1 pt-1">
                              {mine.map((m) => (
                                <span key={m.id} className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-white/10 dark:text-zinc-200">
                                  {m.player?.common_name} ({m.player?.position}) · {formatPrice(m.price)}
                                </span>
                              ))}
                              {mine.length === 0 && <span className="text-[11px] text-slate-400">No signings yet.</span>}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'ownership' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white/95 p-5 dark:border-white/10 dark:bg-[#0d111a]">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Global Player Ownership Lookup
          </h2>
          <form onSubmit={searchOwnership} className="flex gap-2">
            <input
              type="text"
              value={ownershipQ}
              onChange={(e) => setOwnershipQ(e.target.value)}
              placeholder="Search player name (e.g. Messi, Ter Stegen, Bellingham)..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
            />
            <button type="submit" className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-black">
              Find Owner
            </button>
          </form>
          {ownershipRows.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">Search any player to see which manager &amp; club signed them in auction rooms.</p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {ownershipRows.map((r) => (
                <div key={r.purchase_id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-black/40">
                  <div>
                    <p className="font-extrabold text-slate-900 dark:text-white">
                      {r.player?.common_name} ({r.player?.position}) → <span className="text-amber-600 dark:text-amber-300">{r.club_name}</span>
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Manager: {r.manager_name} · Room #{r.room_code} ({r.room_name})
                    </p>
                  </div>
                  <span className="font-mono font-black text-emerald-600 dark:text-emerald-300">{formatPrice(r.price)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'planner' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white/95 p-5 dark:border-white/10 dark:bg-[#0d111a]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Smart Pre-Auction Budget Allocation Planner</h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Adjust department budget percentages below — values convert live into {currency}.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-slate-600 dark:text-zinc-300">Room Budget (€M):</span>
              <input
                type="number"
                min={150}
                max={5000}
                value={planBudgetEurM}
                onChange={(e) => setPlanBudgetEurM(Math.max(100, Number(e.target.value) || 750))}
                className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold dark:border-white/10 dark:bg-black/50 dark:text-white"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-5">
            {(['GK', 'DEF', 'MID', 'FWD', 'BENCH'] as const).map((k) => {
              const pct = alloc[k];
              const eurAmount = Math.round((planBudgetEurM * pct) / 100);
              return (
                <div key={k} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-white/10 dark:bg-black/40">
                  <div className="flex items-center justify-between font-extrabold">
                    <span className="text-slate-800 dark:text-white">{k}</span>
                    <span className="text-amber-600 dark:text-amber-300">{pct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={pct}
                    onChange={(e) => setAlloc((prev) => ({ ...prev, [k]: Number(e.target.value) }))}
                    className="my-2 w-full accent-amber-400"
                  />
                  <p className="font-mono font-bold text-emerald-600 dark:text-emerald-300">{formatPrice(eurAmount)}</p>
                </div>
              );
            })}
          </div>
          <p className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
            Total Allocated: {alloc.GK + alloc.DEF + alloc.MID + alloc.FWD + alloc.BENCH}% of {formatPrice(planBudgetEurM)}
          </p>
        </div>
      )}
    </div>
  );
}

export default function VaultPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-zinc-400">Loading Club Vault...</div>}>
      <VaultContent />
    </Suspense>
  );
}
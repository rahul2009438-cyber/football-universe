'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Bot,
  BrainCircuit,
  Check,
  Clock,
  Copy,
  Gavel,
  LayoutGrid,
  Play,
  Send,
  Sparkles,
  Trophy,
  User,
  Users,
  Zap,
} from 'lucide-react';
import { PlayerCard } from '@/components/PlayerCard';
import { createClient } from '@/lib/supabase/client';
import type {
  AuctionRoom,
  BidRecord,
  Club,
  Player,
  PurchaseRecord,
  RankingEntry,
  RoomMessage,
  RoomParticipant,
} from '@/types/football';

export default function LiveAuctionRoomPage() {
  const { code } = useParams<{ code: string }>();
  const roomCode = (code ?? '').toUpperCase();

  const [room, setRoom] = useState<AuctionRoom | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [bids, setBids] = useState<BidRecord[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [rankings, setRankings] = useState<RankingEntry[]>([]);
  const [currentPlayer, setCurrentPlayer] = useState<Player | null>(null);
  const [myParticipant, setMyParticipant] = useState<RoomParticipant | null>(null);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [userId, setUserId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [autoBidInput, setAutoBidInput] = useState<string>('');
  const [chatInput, setChatInput] = useState('');
  const [inspectSlotId, setInspectSlotId] = useState<string | null>(null);
  const [bidding, setBidding] = useState(false);

  const tickBusyRef = useRef(false);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${roomCode}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Room not found');
        return;
      }
      setRoom(data.room);
      setParticipants(data.participants ?? []);
      setPurchases(data.purchases ?? []);
      setBids(data.bids ?? []);
      setMessages(data.messages ?? []);
      setRankings(data.rankings ?? []);
      setCurrentPlayer(data.currentPlayer ?? null);
      setMyParticipant(data.myParticipant ?? null);
      if (data.myParticipant?.auto_bid_max) {
        setAutoBidInput(String(data.myParticipant.auto_bid_max));
      }
      setError(null);
    } catch {
      setError('Connection lost — retrying...');
    } finally {
      setLoading(false);
    }
  }, [roomCode]);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
    fetch('/api/clubs')
      .then((r) => r.json())
      .then((d) => setClubs(d.clubs ?? []));
    fetchState();
  }, [fetchState]);

  // Supabase Realtime subscription for instant updates + reconnect recovery
  useEffect(() => {
    if (!room?.id) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`room-${room.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'auction_rooms', filter: `id=eq.${room.id}` },
        () => fetchState(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_participants', filter: `room_id=eq.${room.id}` },
        () => fetchState(),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'bids', filter: `room_id=eq.${room.id}` },
        () => fetchState(),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'purchases', filter: `room_id=eq.${room.id}` },
        () => fetchState(),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'room_messages', filter: `room_id=eq.${room.id}` },
        () => fetchState(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [room?.id, fetchState]);

  // Countdown + AI/Lot Settlement Tick loop
  useEffect(() => {
    if (!room || room.status !== 'live') return;

    const timer = setInterval(() => {
      if (room.round_ends_at) {
        const diff = Math.max(0, Math.ceil((new Date(room.round_ends_at).getTime() - Date.now()) / 1000));
        setSecondsLeft(diff);
      }
    }, 300);

    const ticker = setInterval(async () => {
      if (tickBusyRef.current) return;
      tickBusyRef.current = true;
      try {
        const res = await fetch(`/api/rooms/${roomCode}/tick`, { method: 'POST' });
        const d = await res.json();
        if (d.action === 'settled' || d.action === 'ai_bid' || d.action === 'human_auto_bid') {
          await fetchState();
        }
      } finally {
        tickBusyRef.current = false;
      }
    }, 2000);

    return () => {
      clearInterval(timer);
      clearInterval(ticker);
    };
  }, [room, roomCode, fetchState]);

  async function handleJoinRoom() {
    if (!userId) {
      const demoRes = await fetch('/api/auth/demo', { method: 'POST' });
      const demo = await demoRes.json();
      if (demoRes.ok) {
        const supabase = createClient();
        await supabase.auth.signInWithPassword({ email: demo.email, password: demo.password });
        setUserId(demo.userId);
      }
    }
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'join' }),
    });
    const d = await res.json();
    if (!res.ok) setError(d.error || 'Could not join room');
    await fetchState();
  }

  async function handleClubChange(clubId: string) {
    await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'select_club', club_id: clubId }),
    });
    await fetchState();
  }

  async function handleStartAuction() {
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start' }),
    });
    const d = await res.json();
    if (!res.ok) setError(d.error || 'Could not start auction');
    await fetchState();
  }

  async function placeBid(amount: number) {
    if (!room?.current_player_id || bidding) return;
    setBidding(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${roomCode}/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ player_id: room.current_player_id, amount }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error || 'Bid rejected');
      await fetchState();
    } finally {
      setBidding(false);
    }
  }

  async function saveAutoBid(e: React.FormEvent) {
    e.preventDefault();
    const val = autoBidInput.trim() === '' ? null : Number(autoBidInput);
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set_auto_bid', auto_bid_max: val }),
    });
    const d = await res.json();
    if (!res.ok) setError(d.error || 'Failed to set auto-bid');
    await fetchState();
  }

  async function sendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    await fetch(`/api/rooms/${roomCode}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: chatInput }),
    });
    setChatInput('');
    await fetchState();
  }

  function copyInvite() {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const startBid = room?.config?.starting_bid ?? 12;
  const inc = room?.config?.bid_increment ?? 4;
  const minNextBid = room && room.current_bid > 0 && room.highest_bidder_slot_id ? room.current_bid + inc : startBid;
  const highestBidder = participants.find((p) => p.id === room?.highest_bidder_slot_id) ?? null;

  const myPurchases = useMemo(
    () => (myParticipant ? purchases.filter((p) => p.participant_id === myParticipant.id) : []),
    [purchases, myParticipant],
  );

  // Auction Intelligence check
  const auctionAdvice = useMemo(() => {
    if (!myParticipant || !currentPlayer) return null;
    const countPos = myPurchases.filter((p) => p.player?.position === currentPlayer.position).length;
    const maxSquad = room?.config?.squad_size ?? 15;
    const slotsLeft = Math.max(0, maxSquad - myPurchases.length - 1);
    const reserve = slotsLeft * Math.max(4, Math.floor(startBid * 0.6));
    const maxSafe = myParticipant.budget_remaining - reserve;
    if (myPurchases.length >= maxSquad) return { tone: 'warn', text: 'Your squad limit is already full.' };
    if (minNextBid > maxSafe) {
      return {
        tone: 'warn',
        text: `Risky bid: €${minNextBid}M exceeds your safe ceiling (€${Math.max(0, maxSafe)}M) after reserving for ${slotsLeft} remaining slots.`,
      };
    }
    if (countPos === 0) {
      return { tone: 'good', text: `Strong tactical fit: fills an uncovered ${currentPlayer.position} slot safely within budget.` };
    }
    return {
      tone: 'neutral',
      text: `Depth target: you hold ${countPos} ${currentPlayer.position}(s). Safe ceiling up to €${maxSafe}M.`,
    };
  }, [myParticipant, currentPlayer, myPurchases, room?.config?.squad_size, startBid, minNextBid]);

  const inspectedSlot = participants.find((p) => p.id === inspectSlotId) ?? myParticipant ?? participants[0] ?? null;
  const inspectedPurchases = inspectedSlot ? purchases.filter((p) => p.participant_id === inspectedSlot.id) : [];

  if (loading) {
    return <div className="py-16 text-center text-sm text-zinc-400">Connecting to Auction Room {roomCode}...</div>;
  }

  if (!room) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/30 bg-rose-500/10 p-8 text-center">
        <p className="text-lg font-bold text-white">{error ?? 'Auction Room Not Found'}</p>
        <Link href="/auction" className="mt-4 inline-block rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-black">
          Back to Auction Lobby
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Room Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0d111a]/95 p-4 sm:px-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-amber-400/20 px-2.5 py-0.5 font-mono text-xs font-extrabold text-amber-300">
              {room.room_code}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                room.status === 'live'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : room.status === 'completed'
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'bg-amber-500/20 text-amber-200'
              }`}
            >
              {room.status}
            </span>
            <span className="text-xs text-zinc-400">
              {participants.filter((p) => !p.is_ai).length} Human + {participants.filter((p) => p.is_ai).length} AI (10/10 Slots)
            </span>
          </div>
          <h1 className="mt-1 text-xl font-black text-white sm:text-2xl">{room.name}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copyInvite}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-white/10"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Invite URL Copied' : 'Copy Invite Link'}
          </button>

          {!myParticipant && room.status !== 'completed' && (
            <button
              type="button"
              onClick={handleJoinRoom}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-4 py-2 text-xs font-extrabold text-black hover:brightness-110"
            >
              <Users className="h-3.5 w-3.5" />
              Take Over Slot
            </button>
          )}

          {room.status === 'lobby' && room.host_user_id === userId && (
            <button
              type="button"
              onClick={handleStartAuction}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2 text-xs font-extrabold text-black shadow-lg hover:brightness-110"
            >
              <Play className="h-3.5 w-3.5" />
              Launch Live Auction
            </button>
          )}

          {room.status === 'completed' && (
            <div className="flex gap-2">
              <Link
                href={`/squad?room=${room.room_code}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-black"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Squad Builder
              </Link>
              <Link
                href={`/rankings?room=${room.room_code}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-black"
              >
                <Trophy className="h-3.5 w-3.5" />
                Rankings
              </Link>
            </div>
          )}
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

      {/* Main 3-column Arena */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: All 10 Manager Slots */}
        <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#0d111a]/90 p-4 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">10 Club Managers</h2>
            <span className="text-[11px] text-zinc-400">Max {room.config.squad_size} players</span>
          </div>
          <div className="space-y-2">
            {participants.map((p) => {
              const pCount = purchases.filter((x) => x.participant_id === p.id).length;
              const isLeading = room.highest_bidder_slot_id === p.id;
              const isMe = myParticipant?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setInspectSlotId(p.id)}
                  className={`flex w-full items-center justify-between rounded-xl border p-2.5 text-left transition ${
                    isLeading
                      ? 'border-amber-400 bg-amber-400/15 shadow-[0_0_15px_-4px_rgba(212,175,55,0.5)]'
                      : inspectSlotId === p.id
                        ? 'border-sky-400/60 bg-sky-500/10'
                        : 'border-white/5 bg-black/35 hover:border-white/20'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/20 text-[10px] font-black"
                      style={{ backgroundColor: p.club_colors?.primary ?? '#111827', color: '#fff' }}
                    >
                      #{p.slot_number}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        {p.is_ai ? <Bot className="h-3 w-3 text-purple-300" /> : <User className="h-3 w-3 text-emerald-300" />}
                        <p className="truncate text-xs font-bold text-white">
                          {p.club_name} {isMe && <span className="text-amber-300">(You)</span>}
                        </p>
                      </div>
                      <p className="truncate text-[10px] text-zinc-400">
                        {p.is_ai ? p.ai_personality : p.manager_name} · {pCount}/{room.config.squad_size}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-extrabold text-emerald-300">€{p.budget_remaining}M</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: Live Stage or Lobby Config */}
        <div className="space-y-5 lg:col-span-5">
          {room.status === 'lobby' && (
            <div className="space-y-5 rounded-2xl border border-amber-400/25 bg-[#0d111a]/95 p-6">
              <div className="text-center">
                <Gavel className="mx-auto mb-2 h-10 w-10 text-amber-300" />
                <h2 className="text-xl font-black text-white">Pre-Auction Dressing Room</h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Share code <strong className="font-mono text-amber-300">{room.room_code}</strong> or URL with friends. Any
                  unclaimed slots are driven by strategic AI personalities.
                </p>
              </div>

              {myParticipant && (
                <div className="rounded-xl border border-white/10 bg-black/40 p-4">
                  <label className="mb-1.5 block text-xs font-bold text-zinc-300">Change Your Club Before Kickoff</label>
                  <select
                    value={myParticipant.club_id ?? ''}
                    onChange={(e) => handleClubChange(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-xs text-white"
                  >
                    {clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.country})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                  <p className="text-zinc-400">Starting Budget</p>
                  <p className="mt-0.5 font-extrabold text-white">€{room.config.starting_budget}M</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                  <p className="text-zinc-400">Squad Size</p>
                  <p className="mt-0.5 font-extrabold text-white">{room.config.squad_size} Players</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                  <p className="text-zinc-400">Base / Increment</p>
                  <p className="mt-0.5 font-extrabold text-white">
                    €{room.config.starting_bid}M / +€{room.config.bid_increment}M
                  </p>
                </div>
              </div>
            </div>
          )}

          {room.status === 'live' && currentPlayer && (
            <div className="space-y-4 rounded-2xl border border-amber-400/35 bg-[#0d111a]/95 p-5 shadow-2xl">
              {/* Lot Progress & Countdown */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Lot {room.current_queue_index + 1} of {room.player_queue.length}
                </span>
                <div
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-sm font-black ${
                    secondsLeft <= 6
                      ? 'animate-pulse border-rose-400/60 bg-rose-500/20 text-rose-200'
                      : 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  {secondsLeft}s
                </div>
              </div>

              <PlayerCard player={currentPlayer} />

              {/* Current Bid Banner */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-black/50 p-3.5">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-zinc-400">
                    {room.current_bid > 0 ? 'Current Highest Bid' : 'Starting Ask'}
                  </p>
                  <p className="text-2xl font-black text-amber-300">
                    €{room.current_bid > 0 ? room.current_bid : startBid}M
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-zinc-400">Leading Club</p>
                  <p className="truncate text-sm font-extrabold text-white">
                    {highestBidder ? highestBidder.club_name : 'Opening Lot — No Bids Yet'}
                  </p>
                  {highestBidder && (
                    <p className="text-[11px] text-zinc-400">
                      {highestBidder.is_ai ? highestBidder.ai_personality : highestBidder.manager_name}
                    </p>
                  )}
                </div>
              </div>

              {/* Auction Intelligence */}
              {auctionAdvice && (
                <div
                  className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                    auctionAdvice.tone === 'good'
                      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                      : auctionAdvice.tone === 'warn'
                        ? 'border-rose-400/35 bg-rose-500/10 text-rose-200'
                        : 'border-sky-400/30 bg-sky-500/10 text-sky-200'
                  }`}
                >
                  <BrainCircuit className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{auctionAdvice.text}</span>
                </div>
              )}

              {/* Bidding Controls */}
              {myParticipant ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2.5">
                    {[0, inc, inc * 3].map((extra) => {
                      const amt = minNextBid + extra;
                      const disabled =
                        bidding ||
                        room.highest_bidder_slot_id === myParticipant.id ||
                        myParticipant.budget_remaining < amt;
                      return (
                        <button
                          key={amt}
                          type="button"
                          disabled={disabled}
                          onClick={() => placeBid(amt)}
                          className="rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 py-2.5 text-xs font-extrabold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {room.highest_bidder_slot_id === myParticipant.id ? 'Leading' : `Bid €${amt}M`}
                        </button>
                      );
                    })}
                  </div>

                  {/* Optional Auto-Bid Max */}
                  <form onSubmit={saveAutoBid} className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Zap className="absolute left-3 top-2.5 h-3.5 w-3.5 text-sky-300" />
                      <input
                        type="number"
                        min={0}
                        max={myParticipant.budget_remaining}
                        value={autoBidInput}
                        onChange={(e) => setAutoBidInput(e.target.value)}
                        placeholder="Optional Auto-Bid Max (€M)"
                        className="w-full rounded-xl border border-white/10 bg-black/50 py-2 pl-8 pr-3 text-xs text-white outline-none focus:border-sky-400"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
                    >
                      Set Auto-Bid
                    </button>
                  </form>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleJoinRoom}
                  className="w-full rounded-xl bg-sky-400 py-2.5 text-xs font-extrabold text-black"
                >
                  Join Slot to Place Bids
                </button>
              )}
            </div>
          )}

          {room.status === 'completed' && (
            <div className="space-y-4 rounded-2xl border border-emerald-400/30 bg-[#0d111a]/95 p-6">
              <div className="flex items-center gap-3">
                <Trophy className="h-8 w-8 text-amber-300" />
                <div>
                  <h2 className="text-xl font-black text-white">Auction Complete!</h2>
                  <p className="text-xs text-zinc-400">All 10 clubs finalized their squads and explainable rankings are live.</p>
                </div>
              </div>
              {rankings.slice(0, 3).map((r) => {
                const p = participants.find((x) => x.id === r.participant_id);
                return (
                  <div key={r.id} className="rounded-xl border border-white/10 bg-black/40 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-white">
                        #{r.overall_rank} · {p?.club_name}
                      </span>
                      <span className="text-xs font-bold text-amber-300">Balance Index {r.metrics.composite_index}</span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">{r.explanation}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Inspected Club Roster */}
          {inspectedSlot && (
            <div className="rounded-2xl border border-white/10 bg-[#0d111a]/90 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                  {inspectedSlot.club_name} Drafted Squad ({inspectedPurchases.length})
                </h3>
                <span className="text-xs font-bold text-emerald-300">€{inspectedSlot.budget_remaining}M left</span>
              </div>
              {inspectedPurchases.length === 0 ? (
                <p className="text-xs text-zinc-500">No players drafted yet.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {inspectedPurchases.map(
                    (pur) =>
                      pur.player && <PlayerCard key={pur.id} player={pur.player} compact pricePaid={pur.price} />,
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Bid Ledger + Live Chat / Activity Feed */}
        <div className="flex flex-col gap-4 lg:col-span-4">
          <div className="rounded-2xl border border-white/10 bg-[#0d111a]/90 p-4">
            <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-zinc-300">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              Current Lot Bids
            </h2>
            {bids.length === 0 ? (
              <p className="text-xs text-zinc-500">Waiting for opening bid on this lot...</p>
            ) : (
              <div className="space-y-1.5">
                {bids.slice(0, 6).map((b) => {
                  const bidder = participants.find((p) => p.id === b.participant_id);
                  return (
                    <div key={b.id} className="flex items-center justify-between rounded-lg bg-black/35 px-3 py-1.5 text-xs">
                      <span className="font-semibold text-zinc-200">
                        {bidder?.club_name ?? 'Manager'} {b.is_auto_bid && <span className="text-[10px] text-sky-400">(Auto)</span>}
                      </span>
                      <span className="font-mono font-extrabold text-amber-300">€{b.amount}M</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex h-[420px] flex-col rounded-2xl border border-white/10 bg-[#0d111a]/90 p-4">
            <h2 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-zinc-300">
              Room Chat &amp; Auction Replay Feed
            </h2>
            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg px-2.5 py-1.5 text-xs ${
                    m.message_type === 'sold'
                      ? 'border border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                      : m.message_type === 'unsold'
                        ? 'border border-zinc-500/30 bg-zinc-500/10 text-zinc-300'
                        : m.message_type === 'bid'
                          ? 'bg-amber-400/5 text-amber-200/90'
                          : m.message_type === 'system'
                            ? 'bg-sky-500/10 text-sky-200'
                            : 'bg-black/40 text-zinc-200'
                  }`}
                >
                  <span className="font-bold">{m.sender_name}: </span>
                  <span>{m.content}</span>
                </div>
              ))}
            </div>
            <form onSubmit={sendChat} className="mt-3 flex gap-2 border-t border-white/10 pt-3">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Message room managers..."
                className="flex-1 rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white outline-none focus:border-amber-400/50"
              />
              <button
                type="submit"
                className="rounded-xl bg-amber-400 px-3 py-2 text-black transition hover:brightness-110"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
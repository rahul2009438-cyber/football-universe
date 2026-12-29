'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bot,
  BrainCircuit,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  Gavel,
  Hammer,
  LayoutGrid,
  Palette,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { PlayerCard } from '@/components/PlayerCard';
import { useThemeArt } from '@/components/ThemeArtProvider';
import { QUICK_BID_DELTAS } from '@/lib/constants';
import { playBidSound, playOutbidSound, playSoldSound, playUnsoldSound } from '@/lib/sound-engine';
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
  WatchlistItem,
} from '@/types/football';

export default function LiveAuctionRoomPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const roomCode = (code ?? '').toUpperCase();
  const { artStyle, toggleArtStyle, soundEnabled, setSoundEnabled, soundVolume, setSoundVolume } = useThemeArt();

  const [room, setRoom] = useState<AuctionRoom | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [bids, setBids] = useState<BidRecord[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [rankings, setRankings] = useState<RankingEntry[]>([]);
  const [currentPlayer, setCurrentPlayer] = useState<Player | null>(null);
  const [myParticipant, setMyParticipant] = useState<RoomParticipant | null>(null);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [userId, setUserId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [customBidInput, setCustomBidInput] = useState<string>('');
  const [autoBidInput, setAutoBidInput] = useState<string>('');
  const [chatInput, setChatInput] = useState('');
  const [inspectSlotId, setInspectSlotId] = useState<string | null>(null);
  const [bidding, setBidding] = useState(false);
  const [showTrackerDrawer, setShowTrackerDrawer] = useState(true);
  const [showWatchlistDrawer, setShowWatchlistDrawer] = useState(false);
  const [aiCommentary, setAiCommentary] = useState<string | null>(null);
  const [pricePulse, setPricePulse] = useState(false);
  const [hammerBanner, setHammerBanner] = useState<{ outcome: 'sold' | 'unsold'; text: string } | null>(null);

  const tickBusyRef = useRef(false);
  const prevBidRef = useRef<number>(0);
  const prevLeaderRef = useRef<string | null>(null);
  const lastSoldMsgIdRef = useRef<string | null>(null);
  const userInteractedRef = useRef(false);

  useEffect(() => {
    const mark = () => {
      userInteractedRef.current = true;
    };
    window.addEventListener('pointerdown', mark, { once: true });
    return () => window.removeEventListener('pointerdown', mark);
  }, []);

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
      setError('Connection hiccup â€” reconnecting automatically...');
    } finally {
      setLoading(false);
    }
  }, [roomCode]);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null);
      if (data.user) {
        fetch('/api/watchlist')
          .then((r) => r.json())
          .then((w) => setWatchlist(w.watchlist ?? []))
          .catch(() => {});
      }
    });
    fetch('/api/clubs')
      .then((r) => r.json())
      .then((d) => setClubs(d.clubs ?? []));
    fetchState();
  }, [fetchState]);

  // Sound & Animation reactions on real-time room updates
  useEffect(() => {
    if (!room) return;
    if (room.current_bid > prevBidRef.current && room.current_bid > 0) {
      setPricePulse(true);
      const t = setTimeout(() => setPricePulse(false), 700);
      if (soundEnabled && userInteractedRef.current) {
        if (myParticipant && prevLeaderRef.current === myParticipant.id && room.highest_bidder_slot_id !== myParticipant.id) {
          playOutbidSound(soundVolume);
        } else {
          playBidSound(soundVolume);
        }
      }
      prevBidRef.current = room.current_bid;
      prevLeaderRef.current = room.highest_bidder_slot_id;
      return () => clearTimeout(t);
    }
    prevBidRef.current = room.current_bid;
    prevLeaderRef.current = room.highest_bidder_slot_id;
  }, [room?.current_bid, room?.highest_bidder_slot_id, myParticipant, soundEnabled, soundVolume, room]);

  // Hammer SOLD / UNSOLD toast + sound from real-time message events
  useEffect(() => {
    const lastSettle = [...messages].reverse().find((m) => m.message_type === 'sold' || m.message_type === 'unsold');
    if (lastSettle && lastSettle.id !== lastSoldMsgIdRef.current) {
      const isInitialLoad = lastSoldMsgIdRef.current === null;
      lastSoldMsgIdRef.current = lastSettle.id;
      if (!isInitialLoad) {
        setHammerBanner({ outcome: lastSettle.message_type as 'sold' | 'unsold', text: lastSettle.content });
        if (soundEnabled && userInteractedRef.current) {
          if (lastSettle.message_type === 'sold') playSoldSound(soundVolume);
          else playUnsoldSound(soundVolume);
        }
        const t = setTimeout(() => setHammerBanner(null), 2600);
        return () => clearTimeout(t);
      }
    }
  }, [messages, soundEnabled, soundVolume]);

  // Supabase Realtime subscription
  useEffect(() => {
    if (!room?.id) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`room-${room.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'auction_rooms', filter: `id=eq.${room.id}` }, () => fetchState())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_participants', filter: `room_id=eq.${room.id}` }, () => fetchState())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bids', filter: `room_id=eq.${room.id}` }, () => fetchState())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'purchases', filter: `room_id=eq.${room.id}` }, () => fetchState())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'room_messages', filter: `room_id=eq.${room.id}` }, () => fetchState())
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [room?.id, fetchState]);

  // Countdown + Smart AI / Settlement Ticker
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
        if (d.ai_commentary) setAiCommentary(d.ai_commentary);
        if (d.action === 'settled' || d.action === 'ai_bid' || d.action === 'human_auto_bid') {
          await fetchState();
        }
      } finally {
        tickBusyRef.current = false;
      }
    }, 1800);

    return () => {
      clearInterval(timer);
      clearInterval(ticker);
    };
  }, [room, roomCode, fetchState]);

  async function handleJoinRoom() {
    userInteractedRef.current = true;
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

  async function handleToggleReady() {
    await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'toggle_ready' }),
    });
    await fetchState();
  }

  async function handleStartAuction() {
    userInteractedRef.current = true;
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start' }),
    });
    const d = await res.json();
    if (!res.ok) setError(d.error || 'Could not start auction');
    await fetchState();
  }

  async function handleRematch() {
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'rematch' }),
    });
    const d = await res.json();
    if (res.ok && d.room_code) {
      router.push(`/auction/${d.room_code}`);
    }
  }

  async function placeBid(amount: number) {
    userInteractedRef.current = true;
    if (!room?.current_player_id || bidding || !myParticipant) return;
    if (amount > myParticipant.budget_remaining) {
      setError(`Bid â‚¬${amount}M exceeds your remaining â‚¬${myParticipant.budget_remaining}M budget.`);
      return;
    }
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

  async function handleCustomBid(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(customBidInput);
    if (!Number.isInteger(val) || val < minNextBid) {
      setError(`Enter a whole number â‰¥ â‚¬${minNextBid}M.`);
      return;
    }
    await placeBid(val);
    setCustomBidInput('');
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

  const copyShareResult = () => {
    const summary = `Football Universe 2.0 Auction Results (${room?.name} Â· #${room?.room_code}): ${rankings
      .slice(0, 3)
      .map((r) => `#${r.overall_rank} ${participants.find((p) => p.id === r.participant_id)?.club_name ?? 'Club'}`)
      .join(' | ')} â€” ${window.location.href}`;
    navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const startBid = room?.lot_starting_bid || room?.config?.starting_bid || 8;
  const inc = Math.max(1, room?.config?.bid_increment ?? 1);
  const currentHigh = room?.current_bid ?? 0;
  const hasLeader = Boolean(room?.highest_bidder_slot_id && currentHigh > 0);
  const minNextBid = hasLeader ? currentHigh + inc : startBid;
  const highestBidder = participants.find((p) => p.id === room?.highest_bidder_slot_id) ?? null;

  const myPurchases = useMemo(
    () => (myParticipant ? purchases.filter((p) => p.participant_id === myParticipant.id) : []),
    [purchases, myParticipant],
  );

  const currentWatchTarget = useMemo(
    () => (currentPlayer ? watchlist.find((w) => w.player_id === currentPlayer.id) ?? null : null),
    [watchlist, currentPlayer],
  );

  const auctionAdvice = useMemo(() => {
    if (!myParticipant || !currentPlayer) return null;
    const countPos = myPurchases.filter((p) => p.player?.position === currentPlayer.position).length;
    const maxSquad = room?.config?.squad_size ?? 15;
    const slotsLeft = Math.max(0, maxSquad - myPurchases.length - 1);
    const reserve = slotsLeft * Math.max(4, Math.floor(startBid * 0.6));
    const maxSafe = myParticipant.budget_remaining - reserve;
    if (myPurchases.length >= maxSquad) return { tone: 'warn', text: 'Squad limit already full.' };
    if (minNextBid > maxSafe) {
      return {
        tone: 'warn',
        text: `Risky bid: â‚¬${minNextBid}M passes your safe ceiling (â‚¬${Math.max(0, maxSafe)}M) keeping â‚¬${reserve}M for ${slotsLeft} empty slots.`,
      };
    }
    if (countPos === 0) {
      return { tone: 'good', text: `Priority fit: fills an open ${currentPlayer.position} role comfortably within safe budget.` };
    }
    return {
      tone: 'neutral',
      text: `Depth target: holds ${countPos} ${currentPlayer.position}(s). Safe ceiling up to â‚¬${maxSafe}M.`,
    };
  }, [myParticipant, currentPlayer, myPurchases, room?.config?.squad_size, startBid, minNextBid]);

  // Post-auction highlights
  const bestBargain = useMemo(() => {
    if (!purchases.length) return null;
    return [...purchases]
      .filter((p) => p.player)
      .sort((a, b) => (b.player!.base_auction_value - b.price) - (a.player!.base_auction_value - a.price))[0] ?? null;
  }, [purchases]);

  const topPurchase = useMemo(() => {
    if (!purchases.length) return null;
    return [...purchases].sort((a, b) => b.price - a.price)[0] ?? null;
  }, [purchases]);

  const inspectedSlot = participants.find((p) => p.id === inspectSlotId) ?? myParticipant ?? participants[0] ?? null;
  const inspectedPurchases = inspectedSlot ? purchases.filter((p) => p.participant_id === inspectedSlot.id) : [];
  const allHumansTaken = participants.length >= 10 && participants.every((p) => !p.is_ai);

  if (loading) {
    return <div className="py-16 text-center text-sm text-zinc-400">Connecting to Live Arena {roomCode}...</div>;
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
    <div className="space-y-5 pb-28 lg:pb-6">
      {/* Hammer SOLD / UNSOLD Overlay */}
      {hammerBanner && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px]">
          <div
            className={`animate-hammer-stamp flex items-center gap-3 rounded-2xl border-4 px-8 py-5 text-xl font-black uppercase tracking-wider shadow-2xl ${
              hammerBanner.outcome === 'sold'
                ? 'border-amber-300 bg-gradient-to-r from-amber-600 to-yellow-500 text-black'
                : 'border-zinc-400 bg-zinc-900 text-zinc-200'
            }`}
          >
            <Hammer className="h-8 w-8" />
            <span>{hammerBanner.text}</span>
          </div>
        </div>
      )}

      {/* Room Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm sm:px-6 dark:border-white/10 dark:bg-[#0d111a]/95">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-amber-500/20 px-2.5 py-0.5 font-mono text-xs font-extrabold text-amber-700 dark:text-amber-300">
              {room.room_code}
            </span>
            <span className="rounded-full border border-slate-900/10 bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300">
              {room.mode} Â· {room.ai_difficulty} AI
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                room.status === 'live'
                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                  : room.status === 'completed'
                    ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                    : 'bg-amber-500/20 text-amber-700 dark:text-amber-200'
              }`}
            >
              {room.status}
            </span>
            {!myParticipant && (
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-200">
                <Eye className="h-3 w-3" /> Spectator Mode
              </span>
            )}
          </div>
          <h1 className="mt-1 text-xl font-black text-slate-900 sm:text-2xl dark:text-white">{room.name}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Art & Sound mini controls */}
          <button
            type="button"
            onClick={toggleArtStyle}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-900/10 bg-slate-100 px-2.5 py-2 text-xs font-bold text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200"
          >
            {artStyle === 'anime' ? <Palette className="h-3.5 w-3.5 text-amber-500" /> : <Camera className="h-3.5 w-3.5 text-sky-400" />}
            {artStyle === 'anime' ? 'Anime' : 'Real'}
          </button>

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-900/10 bg-slate-100 px-2.5 py-1.5 dark:border-white/10 dark:bg-white/5">
            <button type="button" onClick={() => setSoundEnabled(!soundEnabled)} aria-label="Sound toggle">
              {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-500" /> : <VolumeX className="h-4 w-4 text-zinc-400" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={soundVolume}
              onChange={(e) => setSoundVolume(Number(e.target.value))}
              className="w-14 accent-amber-400"
              aria-label="Sound volume"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowWatchlistDrawer(!showWatchlistDrawer)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-200"
          >
            <Eye className="h-3.5 w-3.5" />
            Watchlist ({watchlist.length})
          </button>

          <button
            type="button"
            onClick={copyInvite}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/10 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 dark:border-white/15 dark:bg-white/5 dark:text-zinc-200"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Invite'}
          </button>

          {!myParticipant && !allHumansTaken && room.status !== 'completed' && (
            <button
              type="button"
              onClick={handleJoinRoom}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-4 py-2 text-xs font-extrabold text-black hover:brightness-110"
            >
              <Users className="h-3.5 w-3.5" />
              Take Slot
            </button>
          )}

          {room.status === 'lobby' && room.host_user_id === userId && (
            <button
              type="button"
              onClick={handleStartAuction}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2 text-xs font-extrabold text-black shadow-lg hover:brightness-110"
            >
              <Play className="h-3.5 w-3.5" />
              Launch Auction
            </button>
          )}

          {room.status === 'completed' && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleRematch}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 px-3 py-2 text-xs font-extrabold text-sky-700 dark:text-sky-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Rematch
              </button>
              <Link href={`/squad?room=${room.room_code}`} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-black">
                <LayoutGrid className="h-3.5 w-3.5" /> Squad Builder
              </Link>
              <Link href={`/rankings?room=${room.room_code}`} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-black">
                <Trophy className="h-3.5 w-3.5" /> Rankings
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Private Watchlist Expandable Drawer */}
      {showWatchlistDrawer && (
        <div className="rounded-2xl border border-amber-500/35 bg-white/95 p-4 shadow-md dark:bg-[#0d111a]/95">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Your Private Shortlist &amp; Max Bids (Hidden from rivals &amp; AI)
            </h2>
            <Link href="/players" className="text-xs font-bold text-sky-600 underline dark:text-sky-300">
              Manage Watchlist â†’
            </Link>
          </div>
          {watchlist.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">No targets saved yet. Add players from Player Collection.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {watchlist.map((w) => (
                <div key={w.id} className="rounded-xl border border-slate-900/10 bg-slate-50 p-2.5 text-xs dark:border-white/10 dark:bg-black/40">
                  <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                    <span className="truncate">{w.player?.common_name ?? w.player_id}</span>
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-300">
                      {w.priority.toUpperCase()}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                    {w.player?.position} Â· Max Personal: <strong>â‚¬{w.max_personal_bid ?? 'â€”'}M</strong>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-200">{error}</div>}

      {/* Main 12-Col Arena */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Persistent Live Squad Purchase Tracker (Expandable on mobile) */}
        <div className="space-y-2.5 rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm lg:col-span-3 dark:border-white/10 dark:bg-[#0d111a]/90">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
              Live Squad Tracker (10)
            </h2>
            <button
              type="button"
              onClick={() => setShowTrackerDrawer(!showTrackerDrawer)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-300"
            >
              {showTrackerDrawer ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              {showTrackerDrawer ? 'Compact' : 'Expand'}
            </button>
          </div>

          <div className="space-y-2">
            {participants.map((p) => {
              const pPurchases = purchases.filter((x) => x.participant_id === p.id);
              const spent = pPurchases.reduce((s, x) => s + x.price, 0);
              const isLeading = room.highest_bidder_slot_id === p.id;
              const isMe = myParticipant?.id === p.id;
              const club = p.club_id ? clubMap.get(p.club_id) : undefined;

              return (
                <div
                  key={p.id}
                  onClick={() => setInspectSlotId(p.id)}
                  className={`cursor-pointer rounded-xl border p-2.5 transition ${
                    isLeading
                      ? 'border-amber-400 bg-amber-400/15 shadow-[0_0_15px_-4px_rgba(212,175,55,0.5)]'
                      : inspectSlotId === p.id
                        ? 'border-sky-400/60 bg-sky-500/10'
                        : 'border-slate-900/10 bg-slate-50 hover:border-amber-400/40 dark:border-white/5 dark:bg-black/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <ClubCrest club={club} fallbackName={p.club_name} colors={p.club_colors} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          {p.is_ai ? <Bot className="h-3 w-3 text-purple-400" /> : <User className="h-3 w-3 text-emerald-400" />}
                          <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                            {p.club_name} {isMe && <span className="text-amber-500">(You)</span>}
                          </p>
                        </div>
                        <p className="truncate text-[10px] text-slate-500 dark:text-zinc-400">
                          {p.is_ai ? p.ai_personality : p.manager_name} Â· {pPurchases.length}/{room.config.squad_size} Â· Spent â‚¬{spent}M
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-black text-emerald-600 dark:text-emerald-300">
                      â‚¬{p.budget_remaining}M
                    </span>
                  </div>

                  {/* Mini Purchased Players List directly visible */}
                  {showTrackerDrawer && pPurchases.length > 0 && (
                    <div className="mt-2 space-y-0.5 border-t border-slate-900/10 pt-1.5 text-[10px] text-slate-700 dark:border-white/10 dark:text-zinc-300">
                      {pPurchases.slice(0, 5).map((pur) => (
                        <div key={pur.id} className="flex justify-between">
                          <span className="truncate">{pur.player?.common_name ?? pur.player_id}</span>
                          <span className="font-mono font-bold text-amber-600 dark:text-amber-300">â‚¬{pur.price}M</span>
                        </div>
                      ))}
                      {pPurchases.length > 5 && (
                        <p className="text-[9px] text-slate-400">+{pPurchases.length - 5} more players</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Center: Live Stage */}
        <div className="space-y-5 lg:col-span-5">
          {room.status === 'lobby' && (
            <div className="space-y-5 rounded-2xl border border-amber-500/30 bg-white/95 p-6 shadow-sm dark:bg-[#0d111a]/95">
              <div className="text-center">
                <Gavel className="mx-auto mb-2 h-10 w-10 text-amber-500" />
                <h2 className="text-xl font-black text-slate-900 dark:text-white">Pre-Auction Lobby</h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
                  Invite Code <strong className="font-mono text-amber-600 dark:text-amber-300">{room.room_code}</strong> Â· Share URL with friends or launch against AI.
                </p>
              </div>

              {/* Shareable Invite Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs">
                <span className="truncate font-mono text-[11px] text-sky-800 dark:text-sky-200">
                  {typeof window !== 'undefined' ? window.location.href : `/auction/${room.room_code}`}
                </span>
                <button
                  type="button"
                  onClick={copyInvite}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-400 px-3 py-1.5 text-[11px] font-extrabold text-black"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Link Copied' : 'Copy Invite Link'}
                </button>
              </div>

              {/* Joined Managers & Ready Status Roster */}
              <div className="space-y-2 rounded-xl border border-slate-900/10 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-black/35">
                <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                  <span>
                    Human Managers ({participants.filter((p) => !p.is_ai).length}/10) Â·{' '}
                    {participants.filter((p) => p.is_ai).length} AI Slots
                  </span>
                  <span>
                    {participants.filter((p) => !p.is_ai && p.is_ready).length}/
                    {participants.filter((p) => !p.is_ai).length} Ready
                  </span>
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {participants
                    .filter((p) => !p.is_ai)
                    .map((hp) => (
                      <div
                        key={hp.id}
                        className="flex items-center justify-between rounded-lg border border-slate-900/10 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-black/45"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-900 dark:text-white">
                            {hp.manager_name} {hp.user_id === room.host_user_id ? 'â˜… Host' : ''}
                          </p>
                          <p className="truncate text-[10px] text-slate-500 dark:text-zinc-400">
                            {hp.club_name} Â· â‚¬{hp.budget_starting}M
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            hp.is_ready
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {hp.is_ready ? 'Ready' : 'Waiting'}
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              {myParticipant && (
                <div className="space-y-3 rounded-xl border border-slate-900/10 bg-slate-50 p-4 dark:border-white/10 dark:bg-black/40">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">Your Ready Status</span>
                    <button
                      type="button"
                      onClick={handleToggleReady}
                      className={`rounded-lg px-3 py-1 text-xs font-extrabold ${
                        myParticipant.is_ready ? 'bg-emerald-500 text-black' : 'bg-amber-400 text-black'
                      }`}
                    >
                      {myParticipant.is_ready ? 'Ready âœ“' : 'Mark Ready'}
                    </button>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-zinc-300">Switch Your Club</label>
                    <select
                      value={myParticipant.club_id ?? ''}
                      onChange={(e) => handleClubChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-900/15 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/70 dark:text-white"
                    >
                      {clubs.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.country})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-900/10 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35">
                  <p className="text-slate-500 dark:text-zinc-400">Budget Rule ({room.config.budget_mode ?? 'preset'})</p>
                  <p className="mt-0.5 font-extrabold text-slate-900 dark:text-white">
                    {room.config.budget_mode === 'random'
                      ? `Random â‚¬${room.config.random_budget_min}-${room.config.random_budget_max}M`
                      : `â‚¬${room.config.starting_budget}M`}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-900/10 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35">
                  <p className="text-slate-500 dark:text-zinc-400">Squad Cap</p>
                  <p className="mt-0.5 font-extrabold text-slate-900 dark:text-white">{room.config.squad_size} Players</p>
                </div>
                <div className="rounded-xl border border-slate-900/10 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35">
                  <p className="text-slate-500 dark:text-zinc-400">Pool &amp; Timer</p>
                  <p className="mt-0.5 font-extrabold text-slate-900 dark:text-white">
                    {room.config.player_pool_size} lots Â· {room.config.countdown_seconds}s
                  </p>
                </div>
              </div>
            </div>
          )}

          {room.status === 'live' && currentPlayer && (
            <div className="space-y-4 rounded-2xl border-2 border-amber-500/40 bg-white/95 p-5 shadow-2xl dark:bg-[#0d111a]/95">
              {/* Lot Header + Animated Countdown */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  <span>
                    Lot {room.current_queue_index + 1}/{room.player_queue.length}
                  </span>
                  <span>Â· {bids.length} bid(s)</span>
                </div>
                <div
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-sm font-black ${
                    secondsLeft <= 6
                      ? 'animate-pulse border-rose-500/60 bg-rose-500/20 text-rose-600 dark:text-rose-200'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-200'
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  {secondsLeft}s
                </div>
              </div>

              {/* Large Featured Center Card */}
              <PlayerCard player={currentPlayer} featured />

              {/* Private Watchlist Alert (only visible to owner) */}
              {currentWatchTarget && (
                <div className="flex items-center justify-between rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-2 text-xs text-amber-900 dark:text-amber-100">
                  <span className="font-bold">
                    â˜… Watchlist ({currentWatchTarget.priority.toUpperCase()}) â€” Private Max: â‚¬{currentWatchTarget.max_personal_bid ?? 'âˆ'}M
                  </span>
                  {currentWatchTarget.max_personal_bid && minNextBid > currentWatchTarget.max_personal_bid && (
                    <span className="inline-flex items-center gap-1 font-extrabold text-rose-500">
                      <AlertTriangle className="h-3.5 w-3.5" /> Above Your Max
                    </span>
                  )}
                </div>
              )}

              {/* Animated Price & Highest Bidder */}
              <div
                className={`grid grid-cols-2 gap-3 rounded-xl border border-slate-900/10 bg-slate-900 p-3.5 text-white dark:border-white/10 dark:bg-black/60 ${
                  pricePulse ? 'animate-bid-pulse' : ''
                }`}
              >
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-zinc-400">
                    {hasLeader ? 'Current Highest Bid' : 'Scaled Opening Ask'}
                  </p>
                  <p className="text-3xl font-black text-amber-300">
                    â‚¬{hasLeader ? currentHigh : startBid}M
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-zinc-400">Leading Manager</p>
                  <p className="truncate text-sm font-extrabold text-white">
                    {highestBidder ? highestBidder.club_name : 'Opening Lot â€” Place 1st Bid'}
                  </p>
                  {highestBidder && (
                    <p className="text-[11px] text-zinc-400">
                      {highestBidder.is_ai ? highestBidder.ai_personality : highestBidder.manager_name}
                    </p>
                  )}
                </div>
              </div>

              {/* AI Strategic Commentary */}
              {aiCommentary && (
                <div className="flex items-start gap-2 rounded-xl border border-purple-500/30 bg-purple-500/10 p-2.5 text-[11px] text-purple-800 dark:text-purple-200">
                  <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{aiCommentary}</span>
                </div>
              )}

              {/* Personal Auction Intelligence */}
              {auctionAdvice && (
                <div
                  className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs ${
                    auctionAdvice.tone === 'good'
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                      : auctionAdvice.tone === 'warn'
                        ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-200'
                        : 'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200'
                  }`}
                >
                  <BrainCircuit className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{auctionAdvice.text}</span>
                </div>
              )}

              {/* Desktop Bidding Dock: +1, +5, +10, +25, +50 + Custom Input */}
              {myParticipant ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-zinc-400">
                      Your Budget: <strong className="font-mono text-emerald-600 dark:text-emerald-300">â‚¬{myParticipant.budget_remaining}M</strong>
                    </span>
                    <span className="text-slate-600 dark:text-zinc-400">
                      Min Valid Bid: <strong className="font-mono text-amber-600 dark:text-amber-300">â‚¬{minNextBid}M</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5">
                    {QUICK_BID_DELTAS.map((delta) => {
                      const amt = hasLeader ? currentHigh + delta : startBid + (delta === 1 ? 0 : delta);
                      const invalidInc = amt < minNextBid;
                      const disabled =
                        bidding ||
                        invalidInc ||
                        room.highest_bidder_slot_id === myParticipant.id ||
                        myParticipant.budget_remaining < amt;
                      return (
                        <button
                          key={delta}
                          type="button"
                          disabled={disabled}
                          onClick={() => placeBid(amt)}
                          className="rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 py-2.5 text-center font-mono text-xs font-black text-black shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <span className="block text-[10px]">+{delta}</span>
                          <span>â‚¬{amt}M</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <form onSubmit={handleCustomBid} className="flex gap-1.5">
                      <input
                        type="number"
                        min={minNextBid}
                        max={myParticipant.budget_remaining}
                        value={customBidInput}
                        onChange={(e) => setCustomBidInput(e.target.value)}
                        placeholder={`Custom â‰¥ â‚¬${minNextBid}M`}
                        className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-400 dark:border-white/10 dark:bg-black/50 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={bidding || room.highest_bidder_slot_id === myParticipant.id}
                        className="shrink-0 rounded-xl bg-emerald-400 px-3 py-2 text-xs font-extrabold text-black disabled:opacity-40"
                      >
                        Bid
                      </button>
                    </form>

                    <form onSubmit={saveAutoBid} className="flex gap-1.5">
                      <div className="relative flex-1">
                        <Zap className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-sky-400" />
                        <input
                          type="number"
                          min={0}
                          max={myParticipant.budget_remaining}
                          value={autoBidInput}
                          onChange={(e) => setAutoBidInput(e.target.value)}
                          placeholder="Private Auto-Max"
                          className="w-full rounded-xl border border-slate-900/15 bg-slate-50 py-2 pl-7 pr-2 text-xs text-slate-900 outline-none focus:border-sky-400 dark:border-white/10 dark:bg-black/50 dark:text-white"
                        />
                      </div>
                      <button
                        type="submit"
                        className="shrink-0 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-700 dark:text-sky-200"
                      >
                        Auto
                      </button>
                    </form>
                  </div>
                </div>
              ) : (
                !allHumansTaken && (
                  <button
                    type="button"
                    onClick={handleJoinRoom}
                    className="w-full rounded-xl bg-sky-400 py-3 text-xs font-extrabold text-black"
                  >
                    Join Open Slot to Place Bids
                  </button>
                )
              )}
            </div>
          )}

          {room.status === 'completed' && (
            <div className="space-y-4 rounded-2xl border border-emerald-500/35 bg-white/95 p-6 dark:bg-[#0d111a]/95">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Trophy className="h-8 w-8 text-amber-400" />
                  <div>
                    <h2 className="text-xl font-black text-slate-900 dark:text-white">Auction Complete!</h2>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">All 10 clubs finalized squads &amp; tactical awards.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copyShareResult}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-200">
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Results Copied' : 'ShaÉ”I•ÍÕ±ÑÌô(€€€€€€€€€€€€€€€€ğ½‰ÕÑÑ½¸ø(€€€€€€€€€€€€€€ğ½‘¥Øø((€€€€€€€€€€€€€ì¼¨A½ÍĞµ…ÕÑ¥½¸¡¥¡±¥¡ÑÌ€¨½ô(€€€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰É¥…À´ÌÍ´éÉ¥µ½±Ì´Èˆø(€€€€€€€€€€€€€€€íÑ½ÁAÕÉ¡…Í”ü¹Á±…å•È€˜˜€ (€€€€€€€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰É½Õ¹‘•µá°‰½É‘•È‰½É‘•Èµ…µ‰•È´ĞÀÀ¼ÌÀ‰œµ…µ‰•È´ĞÀÀ¼ÄÀÀ´ÌÑ•áĞµáÌˆø(€€€€€€€€€€€€€€€€€€€€ñÀ±…ÍÍ9…µ”ô‰™½¹Ğµ‰½±ÕÁÁ•É…Í”Ñ•áĞµ…µ‰•È´ÜÀÀ‘…É¬éÑ•áĞµ…µ‰•È´ÌÀÀˆù5½ÍĞáÁ•¹Í¥Ù”M¥¹¥¹œğ½Àø(€€€€€€€€€€€€€€€€€€€€ñÀ±…ÍÍ9…µ”ô‰µĞ´Ä™½¹Ğµ•áÑÉ…‰½±Ñ•áĞµÍ±…Ñ”´äÀÀ‘…É¬éÑ•áĞµİ¡¥Ñ”ˆø(€€€€€€€€€€€€€€€€€€€€€íÑ½ÁAÕÉ¡…Í”¹Á±…å•È¹½µµ½¹}¹…µ•ôƒŠPƒŠ
±íÑ½ÁAÕÉ¡…Í”¹ÁÉ¥•õ4(€€€€€€€€€€€€€€€€€€€€ğ½Àø(€€€€€€€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€€€€€¥ô(€€€€€€€€€€€€€€€í‰•ÍÑ	…É…¥¸ü¹Á±…å•È€˜˜€ (€€€€€€€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰É½Õ¹‘•µá°‰½É‘•È‰½É‘•Èµ•µ•É…±´ĞÀÀ¼ÌÀ‰œµ•µ•É…±´ÔÀÀ¼ÄÀÀ´ÌÑ•áĞµáÌˆø(€€€€€€€€€€€€€€€€€€€€ñÀ±…ÍÍ9…µ”ô‰™½¹Ğµ‰½±ÕÁÁ•É…Í”Ñ•áĞµ•µ•É…±´ÜÀÀ‘…É¬éÑ•áĞµ•µ•É…±´ÌÀÀˆù	•ÍĞY…±Õ”	…É…¥¸ğ½Àø(€€€€€€€€€€€€€€€€€€€€ñÀ±…ÍÍ9…µ”ô‰µĞ´Ä™½¹Ğµ•áÑÉ…‰½±Ñ•áĞµÍ±…Ñ”´äÀÀ‘…É¬éÑ•áĞµİ¡¥Ñ”ˆø(€€€€€€€€€€€€€€€€€€€€€í‰•ÍÑ	…É…¥¸¹Á±…å•È¹½µµ½¹}¹…µ•ôƒŠPƒŠ
±í‰•ÍÑ	…É…¥¸¹ÁÉ¥•õ4€¡	…Í”ƒŠ
±í‰•ÍÑ	…É…¥¸¹Á±…å•È¹‰…Í•}…ÕÑ¥½¹}Ù…±Õ•õ4¤(€€€€€€€€€€€€€€€€€€€€ğ½Àø(€€€€€€€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€€€€€¥ô(€€€€€€€€€€€€€€ğ½‘¥Øø((€€€€€€€€€€€€€íÉ…¹­¥¹Ì¹Í±¥” À°€Ì¤¹µ…À ¡È¤€ôøì(€€€€€€€€€€€€€€€½¹ÍĞÀ€ôÁ…ÉÑ¥¥Á…¹ÑÌ¹™¥¹ ¡à¤€ôøà¹¥€ôôôÈ¹Á…ÉÑ¥¥Á…¹Ñ}¥¤ì(€€€€€€€€€€€€€€€É•ÑÕÉ¸€ (€€€€€€€€€€€€€€€€€€ñ‘¥Ø­•äõíÈ¹¥‘ô±…ÍÍ9…µ”ô‰É½Õ¹‘•µá°‰½É‘•È‰½É‘•ÈµÍ±…Ñ”´äÀÀ¼ÄÀ‰œµÍ±…Ñ”´ÔÀÀ´Ì¸Ô‘…É¬é‰½É‘•Èµİ¡¥Ñ”¼ÄÀ‘…É¬é‰œµ‰±…¬¼ĞÀˆø(€€€€€€€€€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰™±•à¥Ñ•µÌµ•¹Ñ•È©ÕÍÑ¥™äµ‰•Ñİ••¸ˆø(€€€€€€€€€€€€€€€€€€€€€€ñÍÁ…¸±…ÍÍ9…µ”ô‰Ñ•áĞµÍ´™½¹Ğµ•áÑÉ…‰½±Ñ•áĞµÍ±…Ñ”´äÀÀ‘…É¬éÑ•áĞµİ¡¥Ñ”ˆø(€€€€€€€€€€€€€€€€€€€€€€€€íÈ¹½Ù•É…±±}É…¹­ôƒ
ÜíÀü¹±Õ‰}¹…µ•ô(€€€€€€€€€€€€€€€€€€€€€€ğ½ÍÁ…¸ø(€€€€€€€€€€€€€€€€€€€€€€ñÍÁ…¸±…ÍÍ9…µ”ô‰Ñ•áĞµáÌ™½¹Ğµ‰½±Ñ•áĞµ…µ‰•È´ØÀÀ‘…É¬éÑ•áĞµ…µ‰•È´ÌÀÀˆù	…±…¹”%¹‘•àíÈ¹µ•ÑÉ¥Ì¹½µÁ½Í¥Ñ•}¥¹‘•áôğ½ÍÁ…¸ø(€€€€€€€€€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€€€€€€€€€ñÀ±…ÍÍ9…µ”ô‰µĞ´ÄÑ•áĞµáÌÑ•áĞµÍ±…Ñ”´ØÀÀ‘…É¬éÑ•áĞµé¥¹Œ´ĞÀÀˆùíÈ¹•áÁ±…¹…Ñ¥½¹ôğ½Àø(€€€€€€€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€€€€€¤ì(€€€€€€€€€€€€€ô¥ô(€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€¥ô((€€€€€€€€€ì¼¨%¹ÍÁ•Ñ•±ÕˆI½ÍÑ•È€¨½ô(€€€€€€€€€í¥¹ÍÁ•Ñ•‘M±½Ğ€˜˜€ (€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰É½Õ¹‘•´Éá°‰½É‘•È‰½É‘•ÈµÍ±…Ñ”´äÀÀ¼ÄÀ‰œµİ¡¥Ñ”¼äÔÀ´ĞÍ¡…‘½ÜµÍ´‘…É¬é‰½É‘•Èµİ¡¥Ñ”¼ÄÀ‘…É¬é‰œµlŒÁÄÄÅ…t¼äÀˆø(€€€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰µˆ´Ì™±•à¥Ñ•µÌµ•¹Ñ•È©ÕÍÑ¥™äµ‰•Ñİ••¸ˆø(€€€€€€€€€€€€€€€€ñ Ì±…ÍÍ9…µ”ô‰Ñ•áĞµáÌ™½¹Ğµ•áÑÉ…‰½±ÕÁÁ•É…Í”ÑÉ…­¥¹œµİ¥‘•ÈÑ•áĞµÍ±…Ñ”´ÜÀÀ‘…É¬éÑ•áĞµé¥¹Œ´ÌÀÀˆø(€€€€€€€€€€€€€€€€€í¥¹ÍÁ•Ñ•‘M±½Ğ¹±Õ‰}¹…µ•ôÉ…™Ñ•MÅÕ…€¡í¥¹ÍÁ•Ñ•‘AÕÉ¡…Í•Ì¹±•¹Ñ¡ô¤(€€€€€€€€€€€€€€€€ğ½ Ìø(€€€€€€€€€€€€€€€€ñÍÁ…¸±…ÍÍ9…µ”ô‰Ñ•áĞµáÌ™½¹Ğµ‰½±Ñ•áĞµ•µ•É…±´ØÀÀ‘…É¬éÑ•áĞµ•µ•É…±´ÌÀÀˆûŠ
±í¥¹ÍÁ•Ñ•‘M±½Ğ¹‰Õ‘•Ñ}É•µ…¥¹¥¹õ4±•™Ğğ½ÍÁ…¸ø(€€€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€€í¥¹ÍÁ•Ñ•‘AÕÉ¡…Í•Ì¹±•¹Ñ €ôôô€À€ü€ (€€€€€€€€€€€€€€€€ñÀ±…ÍÍ9…µ”ô‰Ñ•áĞµáÌÑ•áĞµÍ±…Ñ”´ÔÀÀ‘…É¬éÑ•áĞµé¥¹Œ´ÔÀÀˆù9¼Á±…å•ÉÌ‘É…™Ñ•å•Ğ¸ğ½Àø(€€€€€€€€€€€€€€¤€è€ (€€€€€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰É¥…À´ÈÍ´éÉ¥µ½±Ì´Èˆø(€€€€€€€€€€€€€€€€€í¥¹ÍÁ•Ñ•‘AÕÉ¡…Í•Ì¹µ…À (€€€€€€€€€€€€€€€€€€€€¡ÁÕÈ¤€ôø(€€€€€€€€€€€€€€€€€€€€€ÁÕÈ¹Á±…å•È€˜˜€ñA±…å•É…É­•äõíÁÕÈ¹¥‘ôÁ±…å•ÈõíÁÕÈ¹Á±…å•Éô½µÁ…ĞÁÉ¥•A…¥õíÁÕÈ¹ÁÉ¥•ô€¼ø°(€€€€€€€€€€€€€€€€€€¥ô(€€€€€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€€€¥ô(€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€¥ô(€€€€€€€€ğ½‘¥Øø((€€€€€€€ì¼¨I¥¡Ğè	¥1•‘•È€˜¡…Ğ€¨½ô(€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰™±•à™±•àµ½°…À´Ğ±œé½°µÍÁ…¸´Ğˆø(€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰É½Õ¹‘•´Éá°‰½É‘•È‰½É‘•ÈµÍ±…Ñ”´äÀÀ¼ÄÀ‰œµİ¡¥Ñ”¼äÔÀ´ĞÍ¡…‘½ÜµÍ´‘…É¬é‰½É‘•Èµİ¡¥Ñ”¼ÄÀ‘…É¬é‰œµlŒÁÄÄÅ…t¼äÀˆø(€€€€€€€€€€€€ñ È±…ÍÍ9…µ”ô‰µˆ´È¸Ô™±•à¥Ñ•µÌµ•¹Ñ•È…À´Ä¸ÔÑ•áĞµáÌ™½¹Ğµ•áÑÉ…‰½±ÕÁÁ•É…Í”ÑÉ…­¥¹œµİ¥‘•ÈÑ•áĞµÍ±…Ñ”´ÜÀÀ‘…É¬éÑ•áĞµé¥¹Œ´ÌÀÀˆø(€€€€€€€€€€€€€€ñMÁ…É­±•Ì±…ÍÍ9…µ”ô‰ ´Ì¸ÔÜ´Ì¸ÔÑ•áĞµ…µ‰•È´ÔÀÀˆ€¼ø(€€€€€€€€€€€€€1¥Ù”	¥!¥ÍÑ½Éä(€€€€€€€€€€€€ğ½ Èø(€€€€€€€€€€€í‰¥‘Ì¹±•¹Ñ €ôôô€À€ü€ (€€€€€€€€€€€€€€ñÀ±…ÍÍ9…µ”ô‰Ñ•áĞµáÌÑ•áĞµÍ±…Ñ”´ÔÀÀ‘…É¬éÑ•áĞµé¥¹Œ´ÔÀÀˆù]…¥Ñ¥¹œ™½È½Á•¹¥¹œ‰¥½¸Ñ¡¥Ì±½Ğ¸¸¸ğ½Àø(€€€€€€€€€€€€¤€è€ (€€€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰ÍÁ…”µä´Ä¸Ôˆø(€€€€€€€€€€€€€€€í‰¥‘Ì¹Í±¥” À°€à¤¹µ…À ¡ˆ°¥‘à¤€ôøì(€€€€€€€€€€€€€€€€€½¹ÍĞ‰¥‘‘•È€ôÁ…ÉÑ¥¥Á…¹ÑÌ¹™¥¹ ¡À¤€ôøÀ¹¥€ôôôˆ¹Á…ÉÑ¥¥Á…¹Ñ}¥¤ì(€€€€€€€€€€€€€€€€€½¹ÍĞÁÉ•Ù	¥€ô‰¥‘Ím¥‘à€¬€Åtü¹…µ½Õ¹Ğ€üü¹Õ±°ì(€€€€€€€€€€€€€€€€€½¹ÍĞÑ¥µ•MÑÈ€ô¹•Ü…Ñ”¡ˆ¹É•…Ñ•‘}…Ğ¤¹Ñ½1½…±•Q¥µ•MÑÉ¥¹œ¡mt°ì(€€€€€€€€€€€€€€€€€€€¡½ÕÈè€œÈµ‘¥¥Ğœ°(€€€€€€€€€€€€€€€€€€€µ¥¹ÕÑ”è€œÈµ‘¥¥Ğœ°(€€€€€€€€€€€€€€€€€€€Í•½¹è€œÈµ‘¥¥Ğœ°(€€€€€€€€€€€€€€€€€ô¤ì(€€€€€€€€€€€€€€€€€É•ÑÕÉ¸€ (€€€€€€€€€€€€€€€€€€€€ñ‘¥Ø(€€€€€€€€€€€€€€€€€€€€€­•äõíˆ¹¥‘ô(€€€€€€€€€€€€€€€€€€€€€±…ÍÍ9…µ”õí™±•à¥Ñ•µÌµ•¹Ñ•È©ÕÍÑ¥™äµ‰•Ñİ••¸…À´ÈÉ½Õ¹‘•µ±œÁà´ÌÁä´Ä¸ÔÑ•áĞµáÌ€‘ì(€€€€€€€€€€€€€€€€€€€€€€€¥‘à€ôôô€À(€€€€€€€€€€€€€€€€€€€€€€€€€€ü€‰½É‘•È‰½É‘•Èµ…µ‰•È´ĞÀÀ¼ĞÀ‰œµ…µ‰•È´ĞÀÀ¼ÄÀ™½¹Ğµ‰½±œ(€€€€€€€€€€€€€€€€€€€€€€€€€€è€‰œµÍ±…Ñ”´ÔÀ‘…É¬é‰œµ‰±…¬¼ÌÔœ(€€€€€€€€€€€€€€€€€€€€€õô(€€€€€€€€€€€€€€€€€€€€ø(€€€€€€€€€€€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰µ¥¸µÜ´Àˆø(€€€€€€€€€€€€€€€€€€€€€€€€ñÍÁ…¸±…ÍÍ9…µ”ô‰‰±½¬ÑÉÕ¹…Ñ”Ñ•áĞµÍ±…Ñ”´àÀÀ‘…É¬éÑ•áĞµé¥¹Œ´ÈÀÀˆø(€€€€€€€€€€€€€€€€€€€€€€€€€í‰¥‘‘•Èü¹±Õ‰}¹…µ”€üü€5…¹…•Èôíˆ¹¥Í}…ÕÑ½}‰¥€˜˜€ñÍÁ…¸±…ÍÍ9…µ”ô‰Ñ•áĞµlÄÁÁátÑ•áĞµÍ­ä´ÔÀÀˆø¡ÕÑ¼¤ğ½ÍÁ…¸ùô(€€€€€€€€€€€€€€€€€€€€€€€€ğ½ÍÁ…¸ø(€€€€€€€€€€€€€€€€€€€€€€€€ñÍÁ…¸±…ÍÍ9…µ”ô‰‰±½¬Ñ•áĞµlÄÁÁátÑ•áĞµÍ±…Ñ”´ĞÀÀ‘…É¬éÑ•áĞµé¥¹Œ´ÔÀÀˆø(€€€€€€€€€€€€€€€€€€€€€€€€€íÑ¥µ•MÑÉôƒ
ÜíÁÉ•Ù	¥€„ôô¹Õ±°€üAÉ•ØƒŠ
°‘íÁÉ•Ù	¥‘õ5€€è=Á•¹¥¹œƒŠ
°‘íÍÑ…ÉÑ	¥‘õ5ô(€€€€€€€€€€€€€€€€€€€€€€€€ğ½ÍÁ…¸ø(€€€€€€€€€€€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€€€€€€€€€€€ñÍÁ…¸±…ÍÍ9…µ”ô‰Í¡É¥¹¬´À™½¹Ğµµ½¹¼™½¹Ğµ•áÑÉ…‰½±Ñ•áĞµ…µ‰•È´ØÀÀ‘…É¬éÑ•áĞµ…µ‰•È´ÌÀÀˆûŠ
±íˆ¹…µ½Õ¹Ñõ4ğ½ÍÁ…¸ø(€€€€€€€€€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€€€€€€€¤ì(€€€€€€€€€€€€€€€ô¥ô(€€€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€¥ô(€€€€€€€€€€ğ½‘¥Øø((€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰™±•à µlĞÌÁÁát™±•àµ½°É½Õ¹‘•´Éá°‰½É‘•È‰½É‘•ÈµÍ±…Ñ”´äÀÀ¼ÄÀ‰œµİ¡¥Ñ”¼äÔÀ´ĞÍ¡…‘½ÜµÍ´‘…É¬é‰½É‘•Èµİ¡¥Ñ”¼ÄÀ‘…É¬é‰œµlŒÁÄÄÅ…t¼äÀˆø(€€€€€€€€€€€€ñ È±…ÍÍ9…µ”ô‰µˆ´È¸ÔÑ•áĞµáÌ™½¹Ğµ•áÑÉ…‰½±ÕÁÁ•É…Í”ÑÉ…­¥¹œµİ¥‘•ÈÑ•áĞµÍ±…Ñ”´ÜÀÀ‘…É¬éÑ•áĞµé¥¹Œ´ÌÀÀˆø(€€€€€€€€€€€€€1¥Ù”Ñ¥Ù¥Ñä€™…µÀì5…¹…•È¡…Ğ(€€€€€€€€€€€€ğ½ Èø(€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰™±•à´ÄÍÁ…”µä´È½Ù•É™±½Üµäµ…ÕÑ¼ÁÈ´Äˆø(€€€€€€€€€€€€€íµ•ÍÍ…•Ì¹µ…À ¡´¤€ôø€ (€€€€€€€€€€€€€€€€ñ‘¥Ø(€€€€€€€€€€€€€€€€€­•äõí´¹¥‘ô(€€€€€€€€€€€€€€€€€±…ÍÍ9…µ”õíÉ½Õ¹‘•µ±œÁà´È¸ÔÁä´Ä¸ÔÑ•áĞµáÌ€‘ì(€€€€€€€€€€€€€€€€€€€´¹µ•ÍÍ…•}ÑåÁ”€ôôô€Í½±œ(€€€€€€€€€€€€€€€€€€€€€€ü€‰½É‘•È‰½É‘•Èµ•µ•É…±´ÔÀÀ¼ÌÔ‰œµ•µ•É…±´ÔÀÀ¼ÄÀÑ•áĞµ•µ•É…±´àÀÀ‘…É¬éÑ•áĞµ•µ•É…±´ÈÀÀœ(€€€€€€€€€€€€€€€€€€€€€€è´¹µ•ÍÍ…•}ÑåÁ”€ôôô€Õ¹Í½±œ(€€€€€€€€€€€€€€€€€€€€€€€€ü€‰½É‘•È‰½É‘•ÈµÍ±…Ñ”´ĞÀÀ¼ÌÀ‰œµÍ±…Ñ”´ÈÀÀ¼ÔÀÑ•áĞµÍ±…Ñ”´ÜÀÀ‘…É¬é‰œµé¥¹Œ´ÔÀÀ¼ÄÀ‘…É¬éÑ•áĞµé¥¹Œ´ÌÀÀœ(€€€€€€€€€€€€€€€€€€€€€€€€è´¹µ•ÍÍ…•}ÑåÁ”€ôôô€‰¥œ(€€€€€€€€€€€€€€€€€€€€€€€€€€ü€‰œµ…µ‰•È´ÔÀÀ¼ÄÀÑ•áĞµ…µ‰•È´äÀÀ‘…É¬éÑ•áĞµ…µ‰•È´ÈÀÀ¼äÀœ(€€€€€€€€€€€€€€€€€€€€€€€€€€è´¹µ•ÍÍ…•}ÑåÁ”€ôôô€ÍåÍÑ•´œ(€€€€€€€€€€€€€€€€€€€€€€€€€€€€ü€‰œµÍ­ä´ÔÀÀ¼ÄÀÑ•áĞµÍ­ä´àÀÀ‘…É¬éÑ•áĞµÍ­ä´ÈÀÀœ(€€€€€€€€€€€€€€€€€€€€€€€€€€€€è€‰œµÍ±…Ñ”´ÄÀÀÑ•áĞµÍ±…Ñ”´äÀÀ‘…É¬é‰œµ‰±…¬¼ĞÀ‘…É¬éÑ•áĞµé¥¹Œ´ÈÀÀœ(€€€€€€€€€€€€€€€€€õô(€€€€€€€€€€€€€€€€ø(€€€€€€€€€€€€€€€€€€ñÍÁ…¸±…ÍÍ9…µ”ô‰™½¹Ğµ‰½±ˆùí´¹Í•¹‘•É}¹…µ•ôè€ğ½ÍÁ…¸ø(€€€€€€€€€€€€€€€€€€ñÍÁ…¸ùí´¹½¹Ñ•¹Ñôğ½ÍÁ…¸ø(€€€€€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€€€¤¥ô(€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€ñ™½É´½¹MÕ‰µ¥ĞõíÍ•¹‘¡…Ñô±…ÍÍ9…µ”ô‰µĞ´Ì™±•à…À´È‰½É‘•ÈµĞ‰½É‘•ÈµÍ±…Ñ”´äÀÀ¼ÄÀÁĞ´Ì‘…É¬é‰½É‘•Èµİ¡¥Ñ”¼ÄÀˆø(€€€€€€€€€€€€€€ñ¥¹ÁÕĞ(€€€€€€€€€€€€€€€ÑåÁ”ô‰Ñ•áĞˆ(€€€€€€€€€€€€€€€Ù…±Õ”õí¡…Ñ%¹ÁÕÑô(€€€€€€€€€€€€€€€½¹¡…¹”õì¡”¤€ôøÍ•Ñ¡…Ñ%¹ÁÕĞ¡”¹Ñ…É•Ğ¹Ù…±Õ”¥ô(€€€€€€€€€€€€€€€Á±…•¡½±‘•Èô‰5•ÍÍ…”µ…¹…•ÉÌ¸¸¸ˆ(€€€€€€€€€€€€€€€±…ÍÍ9…µ”ô‰™±•à´ÄÉ½Õ¹‘•µá°‰½É‘•È‰½É‘•ÈµÍ±…Ñ”´äÀÀ¼ÄÔ‰œµÍ±…Ñ”´ÔÀÁà´ÌÁä´ÈÑ•áĞµáÌÑ•áĞµÍ±…Ñ”´äÀÀ½ÕÑ±¥¹”µ¹½¹”™½ÕÌé‰½É‘•Èµ…µ‰•È´ĞÀÀ‘…É¬é‰½É‘•Èµİ¡¥Ñ”¼ÄÀ‘…É¬é‰œµ‰±…¬¼ÔÀ‘…É¬éÑ•áĞµİ¡¥Ñ”ˆ(€€€€€€€€€€€€€€¼ø(€€€€€€€€€€€€€€ñ‰ÕÑÑ½¸ÑåÁ”ô‰ÍÕ‰µ¥Ğˆ±…ÍÍ9…µ”ô‰É½Õ¹‘•µá°‰œµ…µ‰•È´ĞÀÀÁà´ÌÁä´ÈÑ•áĞµ‰±…¬ˆ…É¥„µ±…‰•°ô‰M•¹µ•ÍÍ…”ˆø(€€€€€€€€€€€€€€€€ñM•¹±…ÍÍ9…µ”ô‰ ´ĞÜ´Ğˆ€¼ø(€€€€€€€€€€€€€€ğ½‰ÕÑÑ½¸ø(€€€€€€€€€€€€ğ½™½É´ø(€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€ğ½‘¥Øø(€€€€€€ğ½‘¥Øø((€€€€€ì¼¨5½‰¥±”MÑ¥­ä	½ÑÑ½´EÕ¥¬µ	¥½¬€¨½ô(€€€€€íÉ½½´¹ÍÑ…ÑÕÌ€ôôô€±¥Ù”œ€˜˜µåA…ÉÑ¥¥Á…¹Ğ€˜˜ÕÉÉ•¹ÑA±…å•È€˜˜€ (€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰™¥á•¥¹Í•Ğµà´À‰½ÑÑ½´´Àè´ĞÀ‰½É‘•ÈµĞ‰½É‘•Èµİ¡¥Ñ”¼ÄÔ‰œµlŒÀÜÀäÁ‘t¼äÔÀ´Ì‰…­‘É½Àµ‰±ÕÈµá°±œé¡¥‘‘•¸ˆø(€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰µàµ…ÕÑ¼™±•àµ…àµÜµ±œ¥Ñ•µÌµ•¹Ñ•È©ÕÍÑ¥™äµ‰•Ñİ••¸…À´Èˆø(€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰Ñ•áĞµáÌÑ•áĞµİ¡¥Ñ”ˆø(€€€€€€€€€€€€€€ñÍÁ…¸±…ÍÍ9…µ”ô‰‰±½¬™½¹Ğµµ½¹¼Ñ•áĞµ…µ‰•È´ÌÀÀ™½¹Ğµ‰±…¬ˆûŠ
±í¡…Í1•…‘•È€üÕÉÉ•¹Ñ!¥ €èÍÑ…ÉÑ	¥‘õ4ğ½ÍÁ…¸ø(€€€€€€€€€€€€€€ñÍÁ…¸±…ÍÍ9…µ”ô‰Ñ•áĞµlÄÁÁátÑ•áĞµé¥¹Œ´ĞÀÀˆùI•´èƒŠ
±íµåA…ÉÑ¥¥Á…¹Ğ¹‰Õ‘•Ñ}É•µ…¥¹¥¹õ4ƒ
ÜíÍ•½¹‘Í1•™ÑõÌğ½ÍÁ…¸ø(€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€€€ñ‘¥Ø±…ÍÍ9…µ”ô‰™±•à…À´Ä¸Ôˆø(€€€€€€€€€€€€€ílÄ°€Ô°€ÄÀ°€ÈÕt¹µ…À ¡¤€ôøì(€€€€€€€€€€€€€€€½¹ÍĞ…µĞ€ô¡…Í1•…‘•È€üÕÉÉ•¹Ñ!¥ €¬€èÍÑ…ÉÑ	¥€¬€¡€ôôô€Ä€ü€À€è¤ì(€€€€€€€€€€€€€€€½¹ÍĞ‘¥Ì€ô‰¥‘‘¥¹œñğ…µĞ€ğµ¥¹9•áÑ	¥ñğÉ½½´¹¡¥¡•ÍÑ}‰¥‘‘•É}Í±½Ñ}¥€ôôôµåA…ÉÑ¥¥Á…¹Ğ¹¥ñğµåA…ÉÑ¥¥Á…¹Ğ¹‰Õ‘•Ñ}É•µ…¥¹¥¹œ€ğ…µĞì(€€€€€€€€€€€€€€€É•ÑÕÉ¸€ (€€€€€€€€€€€€€€€€€€ñ‰ÕÑÑ½¸(€€€€€€€€€€€€€€€€€€€­•äõí‘ô(€€€€€€€€€€€€€€€€€€€ÑåÁ”ô‰‰ÕÑÑ½¸ˆ(€€€€€€€€€€€€€€€€€€€‘¥Í…‰±•õí‘¥Íô(€€€€€€€€€€€€€€€€€€€½¹±¥¬õì ¤€ôøÁ±…•	¥¡…µĞ¥ô(€€€€€€€€€€€€€€€€€€€±…ÍÍ9…µ”ô‰É½Õ¹‘•µ±œ‰œµ…µ‰•È´ĞÀÀÁà´È¸ÔÁä´È™½¹Ğµµ½¹¼Ñ•áĞµáÌ™½¹Ğµ‰±…¬Ñ•áĞµ‰±…¬‘¥Í…‰±•é½Á…¥Ñä´ÌÔˆ(€€€€€€€€€€€€€€€€€€ø(€€€€€€€€€€€€€€€€€€€€­í‘ô(€€€€€€€€€€€€€€€€€€ğ½‰ÕÑÑ½¸ø(€€€€€€€€€€€€€€€€¤ì(€€€€€€€€€€€€€ô¥ô(€€€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€€€ğ½‘¥Øø(€€€€€€€€ğ½‘¥Øø(€€€€€€¥ô(€€€€ğ½‘¥Øø(€€¤ì)ô(
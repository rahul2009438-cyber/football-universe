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
  X,
  Zap,
} from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { DivisionClubPicker } from '@/components/DivisionClubPicker';
import { PlayerCard } from '@/components/PlayerCard';
import { useThemeArt } from '@/components/ThemeArtProvider';
import { QUICK_BID_DELTAS } from '@/lib/constants';
import { playBidSound, playOutbidSound, playSoldSound, playUnsoldSound } from '@/lib/sound-engine';
import { createClient } from '@/lib/supabase/client';
import type {
  AuctionRoom,
  BidRecord,
  Club,
  League,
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
  const [leagues, setLeagues] = useState<League[]>([]);
  const [showClubModal, setShowClubModal] = useState(false);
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
      setError('Connection hiccup — reconnecting automatically...');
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
      .then((d) => {
        setClubs(d.clubs ?? []);
        setLeagues(d.leagues ?? []);
      });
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
      setError(`Bid €${amount}M exceeds your remaining €${myParticipant.budget_remaining}M budget.`);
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
      setError(`Enter a whole number ≥ €${minNextBid}M.`);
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
    const summary = `Football Universe 2.0 Auction Results (${room?.name} · #${room?.room_code}): ${rankings
      .slice(0, 3)
      .map((r) => `#${r.overall_rank} ${participants.find((p) => p.id === r.participant_id)?.club_name ?? 'Club'}`)
      .join(' | ')} — ${window.location.href}`;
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
        text: `Risky bid: €${minNextBid}M passes your safe ceiling (€${Math.max(0, maxSafe)}M) keeping €${reserve}M for ${slotsLeft} empty slots.`,
      };
    }
    if (countPos === 0) {
      return { tone: 'good', text: `Priority fit: fills an open ${currentPlayer.position} role comfortably within safe budget.` };
    }
    return {
      tone: 'neutral',
      text: `Depth target: holds ${countPos} ${currentPlayer.position}(s). Safe ceiling up to €${maxSafe}M.`,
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
              {room.mode} · {room.ai_difficulty} AI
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
              Manage Watchlist →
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
                    {w.player?.position} · Max Personal: <strong>€{w.max_personal_bid ?? '—'}M</strong>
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
                          {p.is_ai ? p.ai_personality : p.manager_name} · {pPurchases.length}/{room.config.squad_size} · Spent €{spent}M
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-black text-emerald-600 dark:text-emerald-300">
                      €{p.budget_remaining}M
                    </span>
                  </div>

                  {/* Mini Purchased Players List directly visible */}
                  {showTrackerDrawer && pPurchases.length > 0 && (
                    <div className="mt-2 space-y-0.5 border-t border-slate-900/10 pt-1.5 text-[10px] text-slate-700 dark:border-white/10 dark:text-zinc-300">
                      {pPurchases.slice(0, 5).map((pur) => (
                        <div key={pur.id} className="flex justify-between">
                          <span className="truncate">{pur.player?.common_name ?? pur.player_id}</span>
                          <span className="font-mono font-bold text-amber-600 dark:text-amber-300">€{pur.price}M</span>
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
                  Invite Code <strong className="font-mono text-amber-600 dark:text-amber-300">{room.room_code}</strong> · Share URL with friends or launch against AI.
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
                    Human Managers ({participants.filter((p) => !p.is_ai).length}/10) ·{' '}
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
                            {hp.manager_name} {hp.user_id === room.host_user_id ? '★ Host' : ''}
                          </p>
                          <p className="truncate text-[10px] text-slate-500 dark:text-zinc-400">
                            {hp.club_name} · €{hp.budget_starting}M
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
                      {myParticipant.is_ready ? 'Ready ✓' : 'Mark Ready'}
                    </button>
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 dark:text-zinc-300">Switch Your Club</label>
                      <button
                        type="button"
                        onClick={() => setShowClubModal(true)}
                        className="text-[10px] font-bold text-sky-600 hover:underline dark:text-sky-300"
                      >
                        Choose by Division →
                      </button>
                    </div>
                    <select
                      value={myParticipant.club_id ?? ''}
                      onChange={(e) => handleClubChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-900/15 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/70 dark:text-white"
                    >
                      {leagues.length > 0
                        ? leagues.map((lg) => {
                            const lgClubs = clubs.filter((c) => c.league_id === lg.id);
                            if (lgClubs.length === 0) return null;
                            return (
                              <optgroup key={lg.id} label={`${lg.name} (${lg.country})`}>
                                {lgClubs.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </optgroup>
                            );
                          })
                        : clubs.map((c) => (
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
                      ? `Random €${room.config.random_budget_min}-${room.config.random_budget_max}M`
                      : `€${room.config.starting_budget}M`}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-900/10 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35">
                  <p className="text-slate-500 dark:text-zinc-400">Squad Cap</p>
                  <p className="mt-0.5 font-extrabold text-slate-900 dark:text-white">{room.config.squad_size} Players</p>
                </div>
                <div className="rounded-xl border border-slate-900/10 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35">
                  <p className="text-slate-500 dark:text-zinc-400">Pool &amp; Timer</p>
                  <p className="mt-0.5 font-extrabold text-slate-900 dark:text-white">
                    {room.config.player_pool_size} lots · {room.config.countdown_seconds}s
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
                  <span>· {bids.length} bid(s)</span>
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
              <PlayerCard key={currentPlayer.id} player={currentPlayer} featured />

              {/* Private Watchlist Alert (only visible to owner) */}
              {currentWatchTarget && (
                <div className="flex items-center justify-between rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-2 text-xs text-amber-900 dark:text-amber-100">
                  <span className="font-bold">
                    ★ Watchlist ({currentWatchTarget.priority.toUpperCase()}) — Private Max: €{currentWatchTarget.max_personal_bid ?? '—'}M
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
                    €{hasLeader ? currentHigh : startBid}M
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-zinc-400">Leading Manager</p>
                  <p className="truncate text-sm font-extrabold text-white">
                    {highestBidder ? highestBidder.club_name : 'Opening Lot — Place 1st Bid'}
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
                      Your Budget: <strong className="font-mono text-emerald-600 dark:text-emerald-300">€{myParticipant.budget_remaining}M</strong>
                    </span>
                    <span className="text-slate-600 dark:text-zinc-400">
                      Min Valid Bid: <strong className="font-mono text-amber-600 dark:text-amber-300">€{minNextBid}M</strong>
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
                          <span>€{amt}M</span>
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
                        placeholder={`Custom ≥ €${minNextBid}M`}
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
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-200"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Results Copied' : 'Share Results'}
                </button>
              </div>

              {/* Post-auction highlights */}
              <div className="grid gap-3 sm:grid-cols-2">
                {topPurchase?.player && (
                  <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs">
                    <p className="font-bold uppercase text-amber-700 dark:text-amber-300">Most Expensive Signing</p>
                    <p className="mt-1 font-extrabold text-slate-900 dark:text-white">
                      {topPurchase.player.common_name} — €{topPurchase.price}M
                    </p>
                  </div>
                )}
                {bestBargain?.player && (
                  <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs">
                    <p className="font-bold uppercase text-emerald-700 dark:text-emerald-300">Best Value Bargain</p>
                    <p className="mt-1 font-extrabold text-slate-900 dark:text-white">
                      {bestBargain.player.common_name} — €{bestBargain.price}M (Base €{bestBargain.player.base_auction_value}M)
                    </p>
                  </div>
                )}
              </div>

              {rankings.slice(0, 3).map((r) => {
                const p = participants.find((x) => x.id === r.participant_id);
                return (
                  <div key={r.id} className="rounded-xl border border-slate-900/10 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-black/40">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        #{r.overall_rank} · {p?.club_name}
                      </span>
                      <span className="text-xs font-bold text-amber-600 dark:text-amber-300">Balance Index {r.metrics.composite_index}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">{r.explanation}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Inspected Club Roster */}
          {inspectedSlot && (
            <div className="rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                  {inspectedSlot.club_name} Drafted Squad ({inspectedPurchases.length})
                </h3>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-300">€{inspectedSlot.budget_remaining}M left</span>
              </div>
              {inspectedPurchases.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-500">No players drafted yet.</p>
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

        {/* Right: Bid Ledger & Chat */}
        <div className="flex flex-col gap-4 lg:col-span-4">
          <div className="rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
            <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Live Bid History
            </h2>
            {bids.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-500">Waiting for opening bid on this lot...</p>
            ) : (
              <div className="space-y-1.5">
                {bids.slice(0, 8).map((b, idx) => {
                  const bidder = participants.find((p) => p.id === b.participant_id);
                  const prevBid = bids[idx + 1]?.amount ?? null;
                  const timeStr = new Date(b.created_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  });
                  return (
                    <div
                      key={b.id}
                      className={`flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-xs ${
                        idx === 0
                          ? 'border border-amber-400/40 bg-amber-400/10 font-bold'
                          : 'bg-slate-50 dark:bg-black/35'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block truncate text-slate-800 dark:text-zinc-200">
                          {bidder?.club_name ?? 'Manager'} {b.is_auto_bid && <span className="text-[10px] text-sky-500">(Auto)</span>}
                        </span>
                        <span className="block text-[10px] text-slate-400 dark:text-zinc-500">
                          {timeStr} · {prevBid !== null ? `Prev €${prevBid}M` : `Opening €${startBid}M`}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono font-extrabold text-amber-600 dark:text-amber-300">€{b.amount}M</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex h-[430px] flex-col rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
            <h2 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
              Live Activity &amp; Manager Chat
            </h2>
            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg px-2.5 py-1.5 text-xs ${
                    m.message_type === 'sold'
                      ? 'border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                      : m.message_type === 'unsold'
                        ? 'border border-slate-400/30 bg-slate-200/50 text-slate-700 dark:bg-zinc-500/10 dark:text-zinc-300'
                        : m.message_type === 'bid'
                          ? 'bg-amber-500/10 text-amber-900 dark:text-amber-200/90'
                          : m.message_type === 'system'
                            ? 'bg-sky-500/10 text-sky-800 dark:text-sky-200'
                            : 'bg-slate-100 text-slate-900 dark:bg-black/40 dark:text-zinc-200'
                  }`}
                >
                  <span className="font-bold">{m.sender_name}: </span>
                  <span>{m.content}</span>
                </div>
              ))}
            </div>
            <form onSubmit={sendChat} className="mt-3 flex gap-2 border-t border-slate-900/10 pt-3 dark:border-white/10">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Message managers..."
                className="flex-1 rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-400 dark:border-white/10 dark:bg-black/50 dark:text-white"
              />
              <button type="submit" className="rounded-xl bg-amber-400 px-3 py-2 text-black" aria-label="Send message">
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Quick-Bid Dock */}
      {room.status === 'live' && myParticipant && currentPlayer && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-[#07090d]/95 p-3 backdrop-blur-xl lg:hidden">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
            <div className="text-xs text-white">
              <span className="block font-mono text-amber-300 font-black">€{hasLeader ? currentHigh : startBid}M</span>
              <span className="text-[10px] text-zinc-400">Rem: €{myParticipant.budget_remaining}M · {secondsLeft}s</span>
            </div>
            <div className="flex gap-1.5">
              {[1, 5, 10, 25].map((d) => {
                const amt = hasLeader ? currentHigh + d : startBid + (d === 1 ? 0 : d);
                const dis = bidding || amt < minNextBid || room.highest_bidder_slot_id === myParticipant.id || myParticipant.budget_remaining < amt;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={dis}
                    onClick={() => placeBid(amt)}
                    className="rounded-lg bg-amber-400 px-2.5 py-2 font-mono text-xs font-black text-black disabled:opacity-35"
                  >
                    +{d}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showClubModal && myParticipant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6">
          <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-amber-500/35 bg-white p-4 shadow-2xl dark:bg-[#090d16]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Switch Club by Division
              </h3>
              <button
                type="button"
                onClick={() => setShowClubModal(false)}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-black"
              >
                <X className="h-3.5 w-3.5" /> Close
              </button>
            </div>
            <DivisionClubPicker
              clubs={clubs}
              leagues={leagues}
              selectedClubId={myParticipant.club_id}
              onSelectClub={(c) => {
                handleClubChange(c.id);
                setShowClubModal(false);
              }}
              compact
            />
          </div>
        </div>
      )}
    </div>
  );
}

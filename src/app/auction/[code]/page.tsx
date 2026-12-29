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
    if (!myParticipant || !currentPlayer) return2 n;
    const countPos = myParticipant ? myPurchases.filter((p) => p.player?.position === currentPlayer.position).length : 0;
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

  const topPurchase = useMemo((p) => {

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
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 px-3 py-2 text-xs font-extrabold text-sky-700 dark:text-sky-200">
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
              className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-300">
              <shield></shield>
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
                        <div key={pur.id} className="flex justify-betwen">
                          <span className="truncate">{pur.player?.common_name ?? pur.player_id}</span>
                          <span className="font-mono font-bold text-amber-600 dark:text-amber-300">â‚¬{pur.price}M</span>
                        </div>
                      ))}ÂˆÜ\˜Ú\Ù\Ë›[™İˆH	‰ˆ
ˆÛ\ÜÓ˜[YOH^VÎY\H^\Û]KMŠŞÜ\˜Ú\Ù\Ë›[™İH_H[Ü™H^Y\œÏÜ‚ˆ
_BˆÙ]‚ˆ
_BˆÙ]‚ˆ
NÂˆJ_rˆÙ]‚ˆÙ]‚‚ˆËÊˆÙ[\ˆ]™HİYÙH
‹ßBˆ]ˆÛ\ÜÓ˜[YOHœÜXÙK^KMHÎ˜ÛÛ\Ü[‹MH‚ˆÜ›ÛÛKœİ]\ÈOOH	ÛØ˜IÈ	‰ˆ
ˆ]ˆÛ\ÜÓ˜[YOHœÜXÙK^KMH›İ[™YL›Ü™\ˆ›Ü™\‹X[X™\‹MLÌÌ™Ë]Ú]KÎMHMˆÚYİË\ÛH\šÎ˜™ËVÈÌLLXWKÎMH‚ˆ]ˆÛ\ÜÓ˜[YOH^XÙ[\ˆ‚ˆØ]™[Û\ÜÓ˜[YOH›^X]]ÈX‹LˆLLËLL^X[X™\‹MLˆÏ‚ˆˆÛ\ÜÓ˜[YOH^^›ÛX›XÚÈ^\Û]KNL\šÎ^]Ú]H”™KP]Xİ[ÛˆØ˜OÚ‚ˆÛ\ÜÓ˜[YOH›]LH^^È^\Û]KMŒ\šÎ^^š[˜ËM‚ˆ[š]HÛÙHİ›Û™ÈÛ\ÜÓ˜[YOH™›Û[[Û›È^X[X™\‹MŒ\šÎ^X[X™\‹LÌÜ›ÛÛKœ›ÛÛWØÛÙ_OÜİ›Û™Ïˆ0­ÈÚ\™HT“Ú]œšY[™ÈÜˆ][˜ÚYØZ[œİRK‚ˆÜ‚ˆÙ]‚‚ˆËÊˆÚ\™XX›H[š]H˜\ˆ
‹ßBˆ]ˆÛ\ÜÓ˜[YOH™›^›^]Ü˜\][\ËXÙ[\ˆ\İYKX™]ÙY[ˆØ\Lˆ›İ[™Y^›Ü™\ˆ›Ü™\‹\ÚŞKMLÌÌ™Ë\ÚŞKMLÌLLÈ^^È‚ˆÜ[ˆÛ\ÜÓ˜[YOH[˜Ø]H›Û[[Û›È^VÌL\H^\ÚŞKN\šÎ^\ÚŞKLŒ‚ˆİ\[ÙˆÚ[™İÈOOH	İ[™Yš[™Y	ÈÈÚ[™İË›ØØ][Û‹š™YˆˆØ]Xİ[Û‹ÉÜ›ÛÛKœ›ÛÛWØÛÙ_XBˆÜÜ[‚ˆ]Û‚ˆ\OH˜]Ûˆ‚ˆÛÛXÚÏ^ØÛÜR[š]_BˆÛ\ÜÓ˜[YOHš[›[™KY›^Úš[šËL][\ËXÙ[\ˆØ\LH›İ[™Y[È™Ë\ÚŞKMLÈKLKH^VÌL\H›ÛY^˜X›Û^X›XÚÈ‚ˆ‚ˆØÛÜYYÈÚXÚÈÛ\ÜÓ˜[YOHšLÈËLÈˆÏˆˆÛÜHÛ\ÜÓ˜[YOHšLÈËLÈˆÏŸBˆØÛÜYYÈ	Ó[šÈÛÜYY	Èˆ	ĞÛÜH[š]H[šÉßBˆØ]Û‚ˆÙ]‚‚ˆËÊˆ›Ú[™YX[˜YÙ\œÈ	ˆ™XYHİ]\È›Üİ\ˆ
‹ßBˆ]ˆÛ\ÜÓ˜[YOHœÜXÙK^KLˆ›İ[™Y^›Ü™\ˆ›Ü™\‹\Û]KNLÌL™Ë\Û]KMLLËH\šÎ˜›Ü™\‹]Ú]KÌL\šÎ˜™ËX›XÚËÌÍH‚ˆ]ˆÛ\ÜÓ˜[YOH™›^][\ËXÙ[\ˆ\İYKX™]ÙY[ˆ^VÌL\H›ÛY^˜X›Û\\˜Ø\ÙH˜XÚÚ[™Ë]ÚY\ˆ^\Û]KMŒ\šÎ^^š[˜ËLÌ‚ˆÜ[‚ˆ{¦js¨®ÊZ®ØœŠ–§¶Çâ–×«¦˜¬j)^aÿ])j»br*ZÛŠ[^®
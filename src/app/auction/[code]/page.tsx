'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Ban,
  BarChart3,
  Bell,
  Bot,
  BrainCircuit,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Eye,
  Flame,
  Gavel,
  Hammer,
  History,
  LayoutGrid,
  Palette,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  Sparkles,
  Star,
  Trophy,
  User,
  Users,
  Vault,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { DivisionClubPicker } from '@/components/DivisionClubPicker';
import { PlayerCard } from '@/components/PlayerCard';
import { useThemeArt } from '@/components/ThemeArtProvider';
import { POOL_MODE_META, QUICK_BID_DELTAS } from '@/lib/constants';
import { playBidSound, playOutbidSound, playSoldSound, playUnsoldSound } from '@/lib/sound-engine';
import { createClient } from '@/lib/supabase/client';
import type {
  AuctionRoom,
  BidRecord,
  Club,
  League,
  Player,
  Position,
  PurchaseRecord,
  RankingEntry,
  RoomMessage,
  RoomParticipant,
  SettledLotSnapshot,
  WatchlistItem,
} from '@/types/football';

type BidStateBadge =
  | 'IDLE'
  | 'BID_SUBMITTED'
  | 'BID_ACCEPTED'
  | 'HIGHEST_BIDDER'
  | 'OUTBID'
  | 'AUCTION_SOLD'
  | 'AUCTION_UNSOLD';

const BID_BADGE_STYLES: Record<BidStateBadge, { label: string; cls: string }> = {
  IDLE: { label: 'READY TO BID', cls: 'border-slate-400/40 bg-slate-500/15 text-slate-700 dark:text-zinc-300' },
  BID_SUBMITTED: { label: 'BID SUBMITTED…', cls: 'border-sky-400/60 bg-sky-500/20 text-sky-700 dark:text-sky-200 animate-pulse' },
  BID_ACCEPTED: { label: 'BID ACCEPTED ✓', cls: 'border-emerald-400/60 bg-emerald-500/20 text-emerald-700 dark:text-emerald-200' },
  HIGHEST_BIDDER: { label: 'HIGHEST BIDDER ★', cls: 'border-emerald-500 bg-emerald-500/25 text-emerald-800 dark:text-emerald-200' },
  OUTBID: { label: 'OUTBID ⚠', cls: 'border-rose-500 bg-rose-500/20 text-rose-700 dark:text-rose-200' },
  AUCTION_SOLD: { label: 'AUCTION SOLD', cls: 'border-amber-500 bg-amber-500/25 text-amber-800 dark:text-amber-200' },
  AUCTION_UNSOLD: { label: 'AUCTION UNSOLD', cls: 'border-zinc-400 bg-zinc-500/20 text-zinc-700 dark:text-zinc-300' },
};

export default function LiveAuctionRoomPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const roomCode = (code ?? '').toUpperCase();
  const { artStyle, toggleArtStyle, soundEnabled, setSoundEnabled, soundVolume, setSoundVolume, currency, formatPrice, fxSnapshot } =
    useThemeArt();

  const [room, setRoom] = useState<AuctionRoom | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [bids, setBids] = useState<BidRecord[]>([]);
  const [allBids, setAllBids] = useState<BidRecord[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [rankings, setRankings] = useState<RankingEntry[]>([]);
  const [currentPlayer, setCurrentPlayer] = useState<Player | null>(null);
  const [unsoldPlayers, setUnsoldPlayers] = useState<Player[]>([]);
  const [queuePreviewPlayers, setQueuePreviewPlayers] = useState<Player[]>([]);
  const [myParticipant, setMyParticipant] = useState<RoomParticipant | null>(null);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [showClubModal, setShowClubModal] = useState(false);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [userId, setUserId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [customBidInput, setCustomBidInput] = useState<string>('');
  const [autoBidInput, setAutoBidInput] = useState<string>('');
  const [chatInput, setChatInput] = useState('');
  const [inspectSlotId, setInspectSlotId] = useState<string | null>(null);
  const [bidSubmitting, setBidSubmitting] = useState(false);
  const [justAcceptedLotId, setJustAcceptedLotId] = useState<string | null>(null);
  const [showTrackerDrawer, setShowTrackerDrawer] = useState(true);
  const [showWatchlistDrawer, setShowWatchlistDrawer] = useState(false);
  const [rightTab, setRightTab] = useState<'bids' | 'timeline' | 'stats' | 'fairness'>('bids');
  const [bidSearch, setBidSearch] = useState('');
  const [aiCommentary, setAiCommentary] = useState<string | null>(null);
  const [pricePulse, setPricePulse] = useState(false);
  const [toastAlert, setToastAlert] = useState<{ tone: 'warn' | 'info' | 'good'; text: string } | null>(null);

  // Selected unsold player IDs for controlled Re-Auction round
  const [selectedReauctionIds, setSelectedReauctionIds] = useState<string[]>([]);
  // Completed Auction Replay cursor
  const [replayIndex, setReplayIndex] = useState<number>(0);

  // Explicit FINITE STATE MACHINE for temporary SOLD / UNSOLD + Club Crest overlay (never gets stuck!)
  const [settledOverlay, setSettledOverlay] = useState<{
    key: string;
    snap: SettledLotSnapshot;
  } | null>(null);

  const tickBusyRef = useRef(false);
  const serverOffsetMsRef = useRef<number>(0);
  const prevBidRef = useRef<number>(0);
  const prevLeaderRef = useRef<string | null>(null);
  const prevLotPlayerRef = useRef<string | null>(null);
  const dismissedOverlaysRef = useRef<Set<string>>(new Set());
  const initialSnapshotSeenRef = useRef<boolean>(false);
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
      if (data.server_now) {
        serverOffsetMsRef.current = Date.parse(data.server_now) - Date.now();
      }
      const nextRoom: AuctionRoom = data.room;
      setRoom(nextRoom);
      setParticipants(data.participants ?? []);
      setPurchases(data.purchases ?? []);
      setBids(data.bids ?? []);
      setAllBids(data.allBids ?? []);
      setMessages(data.messages ?? []);
      setRankings(data.rankings ?? []);
      setCurrentPlayer(data.currentPlayer ?? null);
      setUnsoldPlayers(data.unsoldPlayers ?? []);
      setQueuePreviewPlayers(data.queuePreviewPlayers ?? []);
      setMyParticipant(data.myParticipant ?? null);
      if (data.myParticipant?.auto_bid_max && !autoBidInput) {
        setAutoBidInput(String(data.myParticipant.auto_bid_max));
      }

      // Compute seconds left synchronously using calibrated server clock
      if (nextRoom?.status === 'live' && nextRoom.round_ends_at) {
        const syncedNow = Date.now() + serverOffsetMsRef.current;
        setSecondsLeft(Math.max(0, Math.ceil((Date.parse(nextRoom.round_ends_at) - syncedNow) / 1000)));
      }

      // Trigger temporary SOLD/UNSOLD overlay ONLY once per newly settled lot snapshot
      const snap = nextRoom?.last_settled_lot;
      if (snap && snap.player_id) {
        const snapKey = `${snap.lot_number}:${snap.player_id}:${snap.settled_at}`;
        if (!initialSnapshotSeenRef.current) {
          // On initial page load or reconnect, don't flash an old historical banner forever
          dismissedOverlaysRef.current.add(snapKey);
          initialSnapshotSeenRef.current = true;
        } else if (!dismissedOverlaysRef.current.has(snapKey)) {
          dismissedOverlaysRef.current.add(snapKey);
          setSettledOverlay({ key: snapKey, snap });
          if (soundEnabled && userInteractedRef.current) {
            if (snap.outcome === 'sold') playSoldSound(soundVolume);
            else playUnsoldSound(soundVolume);
          }
        }
      } else {
        initialSnapshotSeenRef.current = true;
      }

      setReconnecting(false);
      setError(null);
    } catch {
      setReconnecting(true);
    } finally {
      setLoading(false);
    }
  }, [roomCode, soundEnabled, soundVolume, autoBidInput]);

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

  // GUARANTEED AUTO-CLEAR for SOLD / UNSOLD overlay & winning club crest (isolated timer — never stuck!)
  useEffect(() => {
    if (!settledOverlay) return;
    const t = window.setTimeout(() => {
      setSettledOverlay(null);
    }, 2200);
    return () => window.clearTimeout(t);
  }, [settledOverlay?.key]);

  // Clear local lot-specific ephemeral indicators when advancing to next lot
  useEffect(() => {
    if (!room) return;
    if (room.current_player_id !== prevLotPlayerRef.current) {
      prevLotPlayerRef.current = room.current_player_id;
      prevBidRef.current = room.current_bid ?? 0;
      prevLeaderRef.current = room.highest_bidder_slot_id ?? null;
      setJustAcceptedLotId(null);
      setCustomBidInput('');
      setError(null);
    }
  }, [room?.current_player_id, room]);

  // Outbid toast + Bid sound reactions
  useEffect(() => {
    if (!room) return;
    if (room.current_bid > prevBidRef.current && room.current_bid > 0) {
      setPricePulse(true);
      const t = setTimeout(() => setPricePulse(false), 650);
      if (
        myParticipant &&
        prevLeaderRef.current === myParticipant.id &&
        room.highest_bidder_slot_id !== myParticipant.id
      ) {
        setToastAlert({
          tone: 'warn',
          text: `You were OUTBID on ${currentPlayer?.common_name ?? 'this lot'}! New high: ${formatPrice(room.current_bid)}`,
        });
        if (soundEnabled && userInteractedRef.current) playOutbidSound(soundVolume);
      } else if (soundEnabled && userInteractedRef.current) {
        playBidSound(soundVolume);
      }
      prevBidRef.current = room.current_bid;
      prevLeaderRef.current = room.highest_bidder_slot_id;
      return () => clearTimeout(t);
    }
    prevBidRef.current = room.current_bid;
    prevLeaderRef.current = room.highest_bidder_slot_id;
  }, [room?.current_bid, room?.highest_bidder_slot_id, myParticipant, currentPlayer?.common_name, soundEnabled, soundVolume, formatPrice, room]);

  // Watchlist arrival notification
  useEffect(() => {
    if (!currentPlayer || room?.status !== 'live') return;
    const match = watchlist.find((w) => w.player_id === currentPlayer.id);
    if (match) {
      setToastAlert({
        tone: 'info',
        text: `Watchlist target ${currentPlayer.common_name} is NOW ON STAGE! (Your private max: ${match.max_personal_bid ? formatPrice(match.max_personal_bid) : 'Unset'})`,
      });
    }
  }, [currentPlayer?.id, room?.status, watchlist, formatPrice]);

  useEffect(() => {
    if (!toastAlert) return;
    const t = setTimeout(() => setToastAlert(null), 4000);
    return () => clearTimeout(t);
  }, [toastAlert]);

  // Supabase Realtime subscription + disconnect fallback poll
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
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setReconnecting(true);
        } else if (status === 'SUBSCRIBED') {
          setReconnecting(false);
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [room?.id, fetchState]);

  // Stable Countdown + Server AI / Settlement Ticker (doesn't thrash on every bid!)
  const roundEndsAtRef = useRef<string | null>(null);
  roundEndsAtRef.current = room?.round_ends_at ?? null;
  const roomStateSigRef = useRef<string>('');
  roomStateSigRef.current = room
    ? `${room.status}:${room.current_player_id ?? ''}:${room.current_bid}:${room.highest_bidder_slot_id ?? ''}`
    : '';
  const roomStatus = room?.status ?? null;

  useEffect(() => {
    if (roomStatus === 'paused') {
      const pausedPoll = setInterval(() => {
        fetchState();
      }, 2500);
      return () => clearInterval(pausedPoll);
    }
    if (roomStatus !== 'live') return;

    const timer = setInterval(() => {
      if (roundEndsAtRef.current) {
        const syncedNow = Date.now() + serverOffsetMsRef.current;
        const diff = Math.max(0, Math.ceil((Date.parse(roundEndsAtRef.current) - syncedNow) / 1000));
        setSecondsLeft(diff);
      }
    }, 250);

    const ticker = setInterval(async () => {
      if (tickBusyRef.current) return;
      tickBusyRef.current = true;
      try {
        const res = await fetch(`/api/rooms/${roomCode}/tick`, { method: 'POST' });
        const d = await res.json();
        if (d.ai_commentary) setAiCommentary(d.ai_commentary);
        const serverSig = d.state
          ? `${d.state.status}:${d.state.current_player_id ?? ''}:${d.state.current_bid}:${d.state.highest_bidder_slot_id ?? ''}`
          : null;
        const drifted = Boolean(serverSig && serverSig !== roomStateSigRef.current);
        if (drifted || d.action === 'settled' || d.action === 'ai_bid' || d.action === 'human_auto_bid') {
          await fetchState();
        }
      } catch {
        setReconnecting(true);
      } finally {
        tickBusyRef.current = false;
      }
    }, 1500);

    return () => {
      clearInterval(timer);
      clearInterval(ticker);
    };
  }, [roomStatus, roomCode, fetchState]);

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
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'select_club', club_id: clubId }),
    });
    const d = await res.json();
    if (!res.ok) setError(d.error || 'Could not switch club');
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

  async function handleUpdateRoomSettings(patch: {
    visibility?: 'public' | 'private';
    countdown_seconds?: number;
    bid_increment?: number;
    round_mode?: 'mixed' | 'positional_rounds';
  }) {
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_settings', ...patch }),
    });
    const d = await res.json();
    if (!res.ok) setError(d.error || 'Update failed');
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

  async function handlePauseAuction() {
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'pause' }),
    });
    const d = await res.json();
    if (!res.ok) setError(d.error || 'Could not pause auction');
    await fetchState();
  }

  async function handleResumeAuction() {
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'resume' }),
    });
    const d = await res.json();
    if (!res.ok) setError(d.error || 'Could not resume auction');
    await fetchState();
  }

  async function handleMoveQueueItem(idx: number, dir: -1 | 1) {
    if (!room?.player_queue) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= room.player_queue.length) return;
    const arr = [...room.player_queue];
    [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_queue', player_queue: arr }),
    });
    if (!res.ok) {
      const d = await res.json();
      setError(d.error || 'Could not update queue');
    }
    await fetchState();
  }

  async function handleToggleFeatured(playerId: string) {
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'toggle_featured', player_id: playerId }),
    });
    if (!res.ok) {
      const d = await res.json();
      setError(d.error || 'Could not mark featured lot');
    }
    await fetchState();
  }

  async function handleToggleMuteParticipant(participantId: string) {
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mute_participant', participant_id: participantId }),
    });
    if (!res.ok) {
      const d = await res.json();
      setError(d.error || 'Could not update chat mute');
    }
    await fetchState();
  }

  async function handleReactMessage(messageId: string, emoji: '🔥' | '👏' | '⚡' | '💎') {
    await fetch(`/api/rooms/${roomCode}/chat`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message_id: messageId, emoji }),
    });
    await fetchState();
  }

  function exportPurchaseCardPng(player: Player, buyerClubName: string, priceEurM: number) {
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 760, 420);
    grad.addColorStop(0, '#090d16');
    grad.addColorStop(0.55, '#111c2d');
    grad.addColorStop(1, '#061512');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 760, 420);

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, 724, 384);

    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`FOOTBALL UNIVERSE 4.0 · OFFICIAL AUCTION SIGNING · ROOM ${roomCode}`, 44, 58);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 38px sans-serif';
    ctx.fillText(player.common_name, 44, 130);

    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${player.position} · ${player.nationality} · ${player.club_name}`, 44, 170);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px sans-serif';
    ctx.fillText(`Signed by ${buyerClubName} · Category: ${player.card_category}`, 44, 225);

    ctx.fillStyle = '#34d399';
    ctx.font = '900 34px sans-serif';
    ctx.fillText(`Final Fee: ${formatPrice(priceEurM)} (€${priceEurM}M)`, 44, 295);

    ctx.fillStyle = '#64748b';
    ctx.font = '13px sans-serif';
    ctx.fillText('Zero Player OVR · Verified Server-Authoritative Auction Record', 44, 365);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `signing-${player.common_name.toLowerCase().replace(/\s+/g, '-')}-${roomCode}.png`;
    a.click();
  }

  async function handleStartReauction() {
    if (selectedReauctionIds.length === 0) return;
    userInteractedRef.current = true;
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reauction', player_ids: selectedReauctionIds }),
    });
    const d = await res.json();
    if (!res.ok) setError(d.error || 'Could not start re-auction');
    else setSelectedReauctionIds([]);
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
    if (!room?.current_player_id || bidSubmitting || !myParticipant) return;
    if (amount > myParticipant.budget_remaining) {
      setError(`Bid ${formatPrice(amount)} exceeds your remaining ${formatPrice(myParticipant.budget_remaining)} budget.`);
      return;
    }
    setBidSubmitting(true);
    setError(null);
    const targetPlayerId = room.current_player_id;
    try {
      const res = await fetch(`/api/rooms/${roomCode}/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ player_id: targetPlayerId, amount }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Bid rejected by server');
      } else {
        setJustAcceptedLotId(targetPlayerId);
      }
      await fetchState();
    } finally {
      setBidSubmitting(false);
    }
  }

  async function handleCustomBid(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(customBidInput);
    if (!Number.isInteger(val) || val < minNextBid) {
      setError(`Enter a whole €M amount ≥ ${minNextBid} (currently ${formatPrice(minNextBid)}).`);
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
    else setToastAlert({ tone: 'good', text: val === null ? 'Private Auto-Bid cleared.' : `Private Auto-Max set to ${formatPrice(val)}.` });
    await fetchState();
  }

  async function sendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const res = await fetch(`/api/rooms/${roomCode}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: chatInput }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || 'Could not send chat message');
    } else {
      setChatInput('');
    }
    await fetchState();
  }

  function copyInvite() {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const copyShareResult = () => {
    const summary = `Football Universe 3.0 Auction Results (${room?.name} · #${room?.room_code}): ${rankings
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
  const highestBidderClub = highestBidder?.club_id ? clubMap.get(highestBidder.club_id) : undefined;

  const myPurchases = useMemo(
    () => (myParticipant ? purchases.filter((p) => p.participant_id === myParticipant.id) : []),
    [purchases, myParticipant],
  );

  // Explicit Bid Status Computation
  const myLatestBidOnLot = useMemo(() => {
    if (!myParticipant || !currentPlayer) return null;
    return bids.find((b) => b.participant_id === myParticipant.id && b.player_id === currentPlayer.id) ?? null;
  }, [bids, myParticipant, currentPlayer]);

  const bidStatus: BidStateBadge = useMemo(() => {
    if (bidSubmitting) return 'BID_SUBMITTED';
    if (settledOverlay) return settledOverlay.snap.outcome === 'sold' ? 'AUCTION_SOLD' : 'AUCTION_UNSOLD';
    if (myParticipant && room?.highest_bidder_slot_id === myParticipant.id) return 'HIGHEST_BIDDER';
    if (myLatestBidOnLot && room?.highest_bidder_slot_id && room.highest_bidder_slot_id !== myParticipant?.id) return 'OUTBID';
    if (justAcceptedLotId && room?.current_player_id === justAcceptedLotId && myLatestBidOnLot) return 'BID_ACCEPTED';
    return 'IDLE';
  }, [bidSubmitting, settledOverlay, myParticipant, room?.highest_bidder_slot_id, justAcceptedLotId, room?.current_player_id, myLatestBidOnLot]);

  // Position Requirement Alerts for My Club
  const myMissingPositions = useMemo(() => {
    if (!myParticipant || !room) return [];
    const counts: Record<Position, number> = {
      GK: myPurchases.filter((p) => p.player?.position === 'GK').length,
      DEF: myPurchases.filter((p) => p.player?.position === 'DEF').length,
      MID: myPurchases.filter((p) => p.player?.position === 'MID').length,
      FWD: myPurchases.filter((p) => p.player?.position === 'FWD').length,
    };
    const reqs: [Position, number][] = [
      ['GK', room.config?.min_gk ?? 1],
      ['DEF', room.config?.min_def ?? 4],
      ['MID', room.config?.min_mid ?? 3],
      ['FWD', room.config?.min_fwd ?? 3],
    ];
    return reqs.filter(([pos, min]) => counts[pos] < min).map(([pos, min]) => ({ pos, have: counts[pos], need: min }));
  }, [myParticipant, room, myPurchases]);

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
    if (minNextBid > myParticipant.budget_remaining) {
      return { tone: 'warn', text: `Insufficient budget: ${formatPrice(minNextBid)} exceeds remaining ${formatPrice(myParticipant.budget_remaining)}.` };
    }
    if (minNextBid > maxSafe) {
      return {
        tone: 'warn',
        text: `Budget Warning: ${formatPrice(minNextBid)} passes safe reserve ceiling (${formatPrice(Math.max(0, maxSafe))}) keeping ${formatPrice(reserve)} for ${slotsLeft} remaining slots.`,
      };
    }
    if (countPos === 0) {
      return { tone: 'good', text: `Priority fit: fills an open ${currentPlayer.position} role comfortably within budget.` };
    }
    return {
      tone: 'neutral',
      text: `Depth target: holds ${countPos} ${currentPlayer.position}(s). Safe ceiling up to ${formatPrice(maxSafe)}.`,
    };
  }, [myParticipant, currentPlayer, myPurchases, room?.config?.squad_size, startBid, minNextBid, formatPrice]);

  // Searchable room bid history & Auction Replay
  const filteredAllBids = useMemo(() => {
    const q = bidSearch.trim().toLowerCase();
    const src = room?.status === 'live' && !q ? bids : allBids;
    if (!q) return src.slice(0, 25);
    return src.filter((b) => {
      const p = participants.find((x) => x.id === b.participant_id);
      return (
        p?.manager_name.toLowerCase().includes(q) ||
        p?.club_name.toLowerCase().includes(q) ||
        b.player_id.toLowerCase().includes(q)
      );
    });
  }, [bidSearch, room?.status, bids, allBids, participants]);

  const orderedReplayPurchases = useMemo(
    () => [...purchases].sort((a, b) => a.lot_number - b.lot_number),
    [purchases],
  );

  // Post-auction highlights
  const bestBargain = useMemo(() => {
    if (!purchases.length) return null;
    return (
      [...purchases]
        .filter((p) => p.player)
        .sort((a, b) => b.player!.base_auction_value - b.price - (a.player!.base_auction_value - a.price))[0] ?? null
    );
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
        <p className="text-lg font-bold text-slate-900 dark:text-white">{error ?? 'Auction Room Not Found'}</p>
        <Link href="/auction" className="mt-4 inline-block rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-black">
          Back to Auction Lobby
        </Link>
      </div>
    );
  }

  const settledClub = settledOverlay?.snap.winner_club_id ? clubMap.get(settledOverlay.snap.winner_club_id) : undefined;
  const badgeCfg = BID_BADGE_STYLES[bidStatus];

  return (
    <div className="space-y-5 pb-28 lg:pb-6">
      {/* Live Auction Toast Notification */}
      {toastAlert && (
        <div
          className={`fixed right-4 top-20 z-40 flex max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-bold shadow-xl backdrop-blur-md ${
            toastAlert.tone === 'warn'
              ? 'border-rose-500 bg-rose-950/95 text-rose-100'
              : toastAlert.tone === 'good'
                ? 'border-emerald-500 bg-emerald-950/95 text-emerald-100'
                : 'border-amber-400 bg-slate-950/95 text-amber-100'
          }`}
        >
          <Bell className="h-4 w-4 shrink-0" />
          <span className="flex-1">{toastAlert.text}</span>
          <button type="button" onClick={() => setToastAlert(null)} aria-label="Dismiss alert">
            <X className="h-3.5 w-3.5 opacity-70" />
          </button>
        </div>
      )}

      {/* Controlled Temporary SOLD / UNSOLD Overlay — Guaranteed auto-clear in 2.2s */}
      {settledOverlay && (
        <div
          onClick={() => setSettledOverlay(null)}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        >
          <div
            className={`animate-hammer-stamp flex max-w-md flex-col items-center gap-3 rounded-3xl border-4 px-7 py-6 text-center shadow-2xl ${
              settledOverlay.snap.outcome === 'sold'
                ? 'border-amber-300 bg-gradient-to-br from-amber-500 via-yellow-400 to-amber-500 text-black'
                : 'border-zinc-400 bg-zinc-900 text-zinc-100'
            }`}
          >
            {settledOverlay.snap.outcome === 'sold' && settledOverlay.snap.winner_club_name ? (
              <ClubCrest club={settledClub} fallbackName={settledOverlay.snap.winner_club_name} size="lg" />
            ) : (
              <Hammer className="h-10 w-10" />
            )}
            <p className="text-xs font-black uppercase tracking-[0.22em]">
              {settledOverlay.snap.outcome === 'sold' ? 'Lot Sold · Entering Club Vault' : 'Lot Went Unsold'}
            </p>
            <p className="text-2xl font-black">{settledOverlay.snap.player_name}</p>
            {settledOverlay.snap.outcome === 'sold' ? (
              <p className="text-sm font-extrabold">
                {settledOverlay.snap.winner_club_name} ({settledOverlay.snap.winner_manager_name}) ·{' '}
                {formatPrice(settledOverlay.snap.price, { includeBaseWhenConverted: true })}
              </p>
            ) : (
              <p className="text-xs opacity-80">Moved to Unsold Player Market for optional Re-Auction.</p>
            )}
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
            {reconnecting && (
              <button
                type="button"
                onClick={fetchState}
                className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-200"
              >
                <RefreshCw className="h-3 w-3 animate-spin" /> Reconnecting…
              </button>
            )}
            {!myParticipant && (
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-200">
                <Eye className="h-3 w-3" /> Spectator Mode
              </span>
            )}
          </div>
          <h1 className="mt-1 text-xl font-black text-slate-900 sm:text-2xl dark:text-white">{room.name}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/vault?room=${room.room_code}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-200"
          >
            <Vault className="h-3.5 w-3.5" />
            Club Vaults
          </Link>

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

          {room.status === 'live' && room.host_user_id === userId && (
            <button
              type="button"
              onClick={handlePauseAuction}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/20 px-3.5 py-2 text-xs font-extrabold text-amber-800 dark:text-amber-200 hover:brightness-110"
            >
              <Pause className="h-3.5 w-3.5" />
              Pause
            </button>
          )}

          {room.status === 'paused' && room.host_user_id === userId && (
            <button
              type="button"
              onClick={handleResumeAuction}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-black hover:brightness-110"
            >
              <Play className="h-3.5 w-3.5" />
              Resume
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
                    {w.player?.position} · Max: <strong>{w.max_personal_bid ? formatPrice(w.max_personal_bid) : 'Unset'}</strong>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-200">{error}</div>}

      {/* Main 12-Col Arena */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Persistent Live Squad Purchase Tracker (10 Club Slots) */}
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

          {/* Squad Completion Tracker & Position Alerts for My Club */}
          {myParticipant && (
            <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px]">
              <div className="flex items-center justify-between font-bold text-amber-800 dark:text-amber-200">
                <span>Squad Progress</span>
                <span>
                  {myPurchases.length}/{room.config.squad_size}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-black/20">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.min(100, Math.round((myPurchases.length / Math.max(1, room.config.squad_size)) * 100))}%` }}
                />
              </div>
              {myMissingPositions.length > 0 && (
                <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  Needs: {myMissingPositions.map((m) => `${m.need - m.have} ${m.pos}`).join(' · ')}
                </p>
              )}
            </div>
          )}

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
                          {p.is_ai ? p.ai_personality : p.manager_name} · {pPurchases.length}/{room.config.squad_size} · Spent{' '}
                          {formatPrice(spent)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-black text-emerald-600 dark:text-emerald-300">
                      {formatPrice(p.budget_remaining)}
                    </span>
                  </div>

                  {showTrackerDrawer && pPurchases.length > 0 && (
                    <div className="mt-2 space-y-0.5 border-t border-slate-900/10 pt-1.5 text-[10px] text-slate-700 dark:border-white/10 dark:text-zinc-300">
                      {pPurchases.slice(0, 5).map((pur) => (
                        <div key={pur.id} className="flex justify-between gap-2">
                          <span className="truncate">{pur.player?.common_name ?? pur.player_id}</span>
                          <span className="shrink-0 font-mono font-bold text-amber-600 dark:text-amber-300">
                            {formatPrice(pur.price)}
                          </span>
                        </div>
                      ))}
                      {pPurchases.length > 5 && <p className="text-[9px] text-slate-400">+{pPurchases.length - 5} more players</p>}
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
                  Invite Code <strong className="font-mono text-amber-600 dark:text-amber-300">{room.room_code}</strong> · Currency View:{' '}
                  <strong>{currency}</strong>
                </p>
              </div>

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
                            {hp.club_name} · {formatPrice(hp.budget_starting)}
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

              {/* Host Private Room Controls */}
              {room.host_user_id === userId && (
                <div className="space-y-2 rounded-xl border border-purple-500/30 bg-purple-500/10 p-3 text-xs">
                  <p className="flex items-center gap-1.5 font-extrabold text-purple-800 dark:text-purple-200">
                    <Settings2 className="h-3.5 w-3.5" /> Host Room Controls
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleUpdateRoomSettings({ visibility: room.visibility === 'private' ? 'public' : 'private' })}
                      className="rounded-lg border border-purple-400/40 bg-white/80 py-1.5 text-[11px] font-bold text-slate-900 dark:bg-black/40 dark:text-white"
                    >
                      {room.visibility === 'private' ? 'Private Room' : 'Public Room'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateRoomSettings({ countdown_seconds: room.config.countdown_seconds === 15 ? 25 : 15 })}
                      className="rounded-lg border border-purple-400/40 bg-white/80 py-1.5 text-[11px] font-bold text-slate-900 dark:bg-black/40 dark:text-white"
                    >
                      Timer: {room.config.countdown_seconds}s
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateRoomSettings({ bid_increment: room.config.bid_increment === 1 ? 2 : 1 })}
                      className="rounded-lg border border-purple-400/40 bg-white/80 py-1.5 text-[11px] font-bold text-slate-900 dark:bg-black/40 dark:text-white"
                    >
                      Min Inc: €{room.config.bid_increment}M
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateRoomSettings({
                          round_mode: room.config.round_mode === 'positional_rounds' ? 'mixed' : 'positional_rounds',
                        })
                      }
                      className="col-span-3 rounded-lg border border-purple-400/40 bg-white/80 py-1.5 text-[11px] font-bold text-slate-900 dark:bg-black/40 dark:text-white"
                    >
                      Sequence: {room.config.round_mode === 'positional_rounds' ? 'Position Rounds (GK→DEF→MID→FWD)' : 'Mixed Random Sequence'}
                    </button>
                  </div>
                </div>
              )}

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
                  <p className="text-slate-500 dark:text-zinc-400">Budget ({room.config.budget_mode ?? 'preset'})</p>
                  <p className="mt-0.5 font-extrabold text-slate-900 dark:text-white">
                    {room.config.budget_mode === 'random'
                      ? `${formatPrice(room.config.random_budget_min)}–${formatPrice(room.config.random_budget_max)}`
                      : formatPrice(room.config.starting_budget)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-900/10 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35">
                  <p className="text-slate-500 dark:text-zinc-400">Squad Cap</p>
                  <p className="mt-0.5 font-extrabold text-slate-900 dark:text-white">{room.config.squad_size} Players</p>
                </div>
                <div className="rounded-xl border border-slate-900/10 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35">
                  <p className="text-slate-500 dark:text-zinc-400">Pool &amp; Timer</p>
                  <p className="mt-0.5 font-extrabold text-slate-900 dark:text-white">
                    {room.player_queue.length || room.config.player_pool_size} lots · {room.config.countdown_seconds}s
                  </p>
                  <p className="mt-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                    {POOL_MODE_META[room.config.pool_mode ?? 'classic_random']?.label ?? 'Classic Random'}
                  </p>
                </div>
              </div>

              {/* Auction Draft Room & Host Queue Manager */}
              {queuePreviewPlayers.length > 0 && (
                <div className="space-y-2 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <p className="font-extrabold text-slate-900 dark:text-amber-200">
                      Auction Draft Room Queue ({queuePreviewPlayers.length} verified lots · Same sequence for all 10 clubs)
                    </p>
                  </div>
                  <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
                    {queuePreviewPlayers.map((qp, idx) => {
                      const isFeatured = (room.featured_player_ids ?? []).includes(qp.id);
                      return (
                        <div
                          key={qp.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-900/10 bg-white/85 px-2.5 py-1.5 dark:border-white/10 dark:bg-black/45"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="font-mono text-[10px] text-slate-400">#{idx + 1}</span>
                            <span className="truncate font-bold text-slate-900 dark:text-white">{qp.common_name}</span>
                            <span className="text-[10px] text-slate-500">{qp.position}</span>
                            {isFeatured && (
                              <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-[9px] font-black text-amber-700 dark:text-amber-300">
                                ★ FEATURED
                              </span>
                            )}
                          </div>
                          {room.host_user_id === userId && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleFeatured(qp.id)}
                                title="Toggle Featured Lot"
                                className={`rounded p-1 ${isFeatured ? 'text-amber-500' : 'text-slate-400 hover:text-amber-400'}`}
                              >
                                <Star className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveQueueItem(idx, -1)}
                                className="rounded p-0.5 text-slate-500 hover:text-white disabled:opacity-30"
                                title="Move up"
                              >
                                <ChevronUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx >= queuePreviewPlayers.length - 1}
                                onClick={() => handleMoveQueueItem(idx, 1)}
                                className="rounded p-0.5 text-slate-500 hover:text-white disabled:opacity-30"
                                title="Move down"
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {room.status === 'paused' && (
            <div className="space-y-4 rounded-2xl border-2 border-amber-400/50 bg-amber-500/10 p-6 text-center shadow-xl">
              <Pause className="mx-auto h-10 w-10 text-amber-400" />
              <h2 className="text-xl font-black text-slate-900 dark:text-white">Auction Paused by Room Host</h2>
              <p className="text-xs text-slate-600 dark:text-zinc-300">
                Current lot ({currentPlayer?.common_name ?? `#${room.current_queue_index + 1}`}) is frozen cleanly with{' '}
                <strong>{room.paused_remaining_seconds ?? 15}s</strong> remaining on the clock.
              </p>
              {room.host_user_id === userId ? (
                <button
                  type="button"
                  onClick={handleResumeAuction}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-5 py-2.5 text-xs font-extrabold text-black"
                >
                  <Play className="h-4 w-4" /> Resume Live Auction
                </button>
              ) : (
                <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                  Synchronized across all connected managers — waiting for host to resume...
                </p>
              )}
            </div>
          )}

          {room.status === 'live' && currentPlayer && (
            <div className="space-y-4 rounded-2xl border-2 border-amber-500/40 bg-white/95 p-5 shadow-2xl dark:bg-[#0d111a]/95">
              {/* Lot Header + Bid Status State Badge + Animated Countdown */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  <span>
                    Lot {room.current_queue_index + 1}/{room.player_queue.length}
                  </span>
                  <span>· {bids.length} bid(s)</span>
                  {(room.featured_player_ids ?? []).includes(currentPlayer.id) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-600 dark:text-amber-300">
                      <Star className="h-3 w-3" /> FEATURED LOT
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black tracking-wider ${badgeCfg.cls}`}>
                    {badgeCfg.label}
                  </span>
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
              </div>

              {/* Large Featured Center Card */}
              <PlayerCard key={currentPlayer.id} player={currentPlayer} featured />

              {/* Private Watchlist Alert (only visible to owner) */}
              {currentWatchTarget && (
                <div className="flex items-center justify-between rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-2 text-xs text-amber-900 dark:text-amber-100">
                  <span className="font-bold">
                    ★ Watchlist ({currentWatchTarget.priority.toUpperCase()}) — Private Max:{' '}
                    {currentWatchTarget.max_personal_bid ? formatPrice(currentWatchTarget.max_personal_bid) : 'Unset'}
                  </span>
                  {currentWatchTarget.max_personal_bid && minNextBid > currentWatchTarget.max_personal_bid && (
                    <span className="inline-flex items-center gap-1 font-extrabold text-rose-500">
                      <AlertTriangle className="h-3.5 w-3.5" /> Above Your Max
                    </span>
                  )}
                </div>
              )}

              {/* Crystal Clear 4-Metric Bid Information Hierarchy */}
              <div
                className={`space-y-3 rounded-xl border border-slate-900/10 bg-slate-900 p-4 text-white dark:border-white/10 dark:bg-black/65 ${
                  pricePulse ? 'animate-bid-pulse' : ''
                }`}
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-zinc-400">
                      {hasLeader ? 'Current Highest Bid' : 'Room Opening Ask'}
                    </p>
                    <p className="text-2xl font-black text-amber-300 sm:text-3xl">
                      {formatPrice(hasLeader ? currentHigh : startBid)}
                    </p>
                    <p className="text-[10px] text-zinc-400">
                      Original Base: {formatPrice(currentPlayer.base_auction_value)} · Lot Open: {formatPrice(startBid)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {highestBidder && (
                      <ClubCrest
                        club={highestBidderClub}
                        fallbackName={highestBidder.club_name}
                        colors={highestBidder.club_colors}
                        size="sm"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-zinc-400">Latest Highest Bidder</p>
                      <p className="truncate text-sm font-extrabold text-white">
                        {highestBidder ? highestBidder.club_name : 'No Bids Yet'}
                      </p>
                      <p className="truncate text-[11px] text-amber-200/90">
                        {highestBidder
                          ? highestBidder.is_ai
                            ? `AI · ${highestBidder.ai_personality}`
                            : highestBidder.manager_name
                          : 'Place opening bid below'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* My Latest Bid + Minimum Next Valid Bid */}
                {myParticipant && (
                  <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-2.5 text-[11px]">
                    <div>
                      <span className="block text-[10px] text-zinc-400">Your Latest Bid</span>
                      <strong className="font-mono text-white">
                        {myLatestBidOnLot ? formatPrice(myLatestBidOnLot.amount) : 'None on lot'}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[10px] text-zinc-400">Min Next Valid Bid</span>
                      <strong className="font-mono text-amber-300">{formatPrice(minNextBid)}</strong>
                    </div>
                    <div>
                      <span className="block text-[10px] text-zinc-400">Remaining Budget</span>
                      <strong className="font-mono text-emerald-300">{formatPrice(myParticipant.budget_remaining)}</strong>
                    </div>
                  </div>
                )}
              </div>

              {/* AI Strategic Commentary */}
              {aiCommentary && (
                <div className="flex items-start gap-2 rounded-xl border border-purple-500/30 bg-purple-500/10 p-2.5 text-[11px] text-purple-800 dark:text-purple-200">
                  <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{aiCommentary}</span>
                </div>
              )}

              {/* Personal Auction Intelligence + Strategy Reserve */}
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
                  <div>
                    <p>{auctionAdvice.text}</p>
                    {myParticipant && myMissingPositions.length > 0 && (
                      <p className="mt-1 text-[10px] opacity-85">
                        Strategy Reserve: keep funds for {myMissingPositions.map((m) => `${m.need - m.have} ${m.pos}`).join(', ')} starters.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Bidding Dock: +1, +5, +10, +25, +50 + Custom Input */}
              {myParticipant ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-5 gap-1.5">
                    {QUICK_BID_DELTAS.map((delta) => {
                      const amt = hasLeader ? currentHigh + delta : startBid + (delta === 1 ? 0 : delta);
                      const invalidInc = amt < minNextBid;
                      const disabled =
                        bidSubmitting ||
                        invalidInc ||
                        room.highest_bidder_slot_id === myParticipant.id ||
                        myParticipant.budget_remaining < amt;
                      return (
                        <button
                          key={delta}
                          type="button"
                          disabled={disabled}
                          onClick={() => placeBid(amt)}
                          className="rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 px-1 py-2 text-center font-mono text-[11px] font-black text-black shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <span className="block text-[9px] uppercase">+{delta}M €</span>
                          <span className="block truncate">{formatPrice(amt)}</span>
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
                        placeholder={`Bid ≥ €${minNextBid}M`}
                        className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-400 dark:border-white/10 dark:bg-black/50 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={bidSubmitting || room.highest_bidder_slot_id === myParticipant.id}
                        className="shrink-0 rounded-xl bg-emerald-400 px-3 py-2 text-xs font-extrabold text-black disabled:opacity-40"
                      >
                        {bidSubmitting ? 'Sending…' : 'Place Bid'}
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
                          placeholder="Auto-Max (€M)"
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
                  <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                    Server bids settle in base EUR millions (€M). Display view: {currency} ({fxSnapshot.isFallback ? 'Baseline' : 'Live ECB'}). Switching currency never alters bids.
                  </p>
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
                    <p className="text-xs text-slate-500 dark:text-zinc-400">All purchased players are now in their Club Vaults.</p>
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

              <div className="grid gap-3 sm:grid-cols-2">
                {topPurchase?.player && (
                  <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs">
                    <p className="font-bold uppercase text-amber-700 dark:text-amber-300">Most Expensive Signing</p>
                    <p className="mt-1 font-extrabold text-slate-900 dark:text-white">
                      {topPurchase.player.common_name} — {formatPrice(topPurchase.price, { includeBaseWhenConverted: true })}
                    </p>
                  </div>
                )}
                {bestBargain?.player && (
                  <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs">
                    <p className="font-bold uppercase text-emerald-700 dark:text-emerald-300">Best Value Bargain</p>
                    <p className="mt-1 font-extrabold text-slate-900 dark:text-white">
                      {bestBargain.player.common_name} — {formatPrice(bestBargain.price)} (Base {formatPrice(bestBargain.player.base_auction_value)})
                    </p>
                  </div>
                )}
              </div>

              {/* Auction Replay Stepper */}
              {orderedReplayPurchases.length > 0 && (
                <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 text-xs">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-extrabold text-sky-800 dark:text-sky-200">
                      <History className="h-3.5 w-3.5" /> Auction Replay ({replayIndex + 1}/{orderedReplayPurchases.length})
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setReplayIndex((i) => Math.max(0, i - 1))}
                        className="rounded border border-sky-500/30 bg-white/80 p-1 text-slate-900 dark:bg-black/40 dark:text-white"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplayIndex((i) => Math.min(orderedReplayPurchases.length - 1, i + 1))}
                        className="rounded border border-sky-500/30 bg-white/80 p-1 text-slate-900 dark:bg-black/40 dark:text-white"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {(() => {
                    const rp = orderedReplayPurchases[replayIndex];
                    const wp = participants.find((p) => p.id === rp?.participant_id);
                    if (!rp) return null;
                    return (
                      <p className="font-semibold text-slate-800 dark:text-zinc-200">
                        Lot #{rp.lot_number}: <strong>{rp.player?.common_name ?? rp.player_id}</strong> ({rp.player?.position}) → SOLD to{' '}
                        <strong>{wp?.club_name ?? 'Club'}</strong> for{' '}
                        <span className="text-amber-600 dark:text-amber-300">{formatPrice(rp.price, { includeBaseWhenConverted: true })}</span>
                      </p>
                    );
                  })()}
                </div>
              )}

              {/* Unsold Player Market & Controlled Re-Auction Round */}
              {unsoldPlayers.length > 0 && (
                <div className="space-y-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-amber-800 dark:text-amber-200">
                      Unsold Player Market ({unsoldPlayers.length} available)
                    </span>
                    {room.host_user_id === userId && (
                      <button
                        type="button"
                        disabled={selectedReauctionIds.length === 0}
                        onClick={handleStartReauction}
                        className="rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-black disabled:opacity-40"
                      >
                        Launch Re-Auction ({selectedReauctionIds.length})
                      </button>
                    )}
                  </div>
                  <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                    {unsoldPlayers.map((up) => {
                      const picked = selectedReauctionIds.includes(up.id);
                      return (
                        <button
                          key={up.id}
                          type="button"
                          onClick={() =>
                            setSelectedReauctionIds((prev) =>
                              prev.includes(up.id) ? prev.filter((x) => x !== up.id) : [...prev, up.id],
                            )
                          }
                          className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                            picked
                              ? 'border-amber-500 bg-amber-400 text-black'
                              : 'border-slate-900/10 bg-white/80 text-slate-700 dark:border-white/10 dark:bg-black/40 dark:text-zinc-200'
                          }`}
                        >
                          {up.common_name} ({up.position}) · {formatPrice(up.base_auction_value)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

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

          {/* Inspected Club Vault Roster */}
          {inspectedSlot && (
            <div className="rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                  {inspectedSlot.club_name} Vault ({inspectedPurchases.length})
                </h3>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-300">
                  {formatPrice(inspectedSlot.budget_remaining)} left
                </span>
              </div>
              {inspectedPurchases.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-500">No players purchased in this club vault yet.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {inspectedPurchases.map(
                    (pur) =>
                      pur.player && (
                        <PlayerCard
                          key={pur.id}
                          player={pur.player}
                          compact
                          pricePaid={pur.price}
                          actionSlot={
                            <button
                              type="button"
                              onClick={() => exportPurchaseCardPng(pur.player!, inspectedSlot.club_name, pur.price)}
                              title="Download Shareable Signing Graphic"
                              className="rounded-lg border border-amber-400/40 bg-amber-400/15 p-1.5 text-amber-300 hover:bg-amber-400/30"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          }
                        />
                      ),
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: LIVE BID ACTIVITY, Timeline, Chat & Fairness Monitor */}
        <div className="flex flex-col gap-4 lg:col-span-4">
          <div className="flex gap-1 rounded-xl border border-slate-900/10 bg-white p-1 text-[11px] font-bold dark:border-white/10 dark:bg-[#0d111a]">
            {[
              { id: 'bids', label: 'Live Bids' },
              { id: 'timeline', label: 'Chat' },
              { id: 'stats', label: 'Stats & Heat' },
              { id: 'fairness', label: 'Fairness' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRightTab(t.id as typeof rightTab)}
                className={`flex-1 rounded-lg py-1.5 transition ${
                  rightTab === t.id ? 'bg-amber-400 text-black' : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {rightTab === 'bids' && (
            <div className="space-y-3 rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  Live Bid Activity ({filteredAllBids.length})
                </h2>
                <div className="relative">
                  <Search className="absolute left-2 top-1.5 h-3 w-3 text-slate-400" />
                  <input
                    type="text"
                    value={bidSearch}
                    onChange={(e) => setBidSearch(e.target.value)}
                    placeholder="Filter bids..."
                    className="w-32 rounded-lg border border-slate-200 bg-slate-50 py-1 pl-6 pr-2 text-[11px] text-slate-900 outline-none dark:border-white/10 dark:bg-black/40 dark:text-white"
                  />
                </div>
              </div>
              {filteredAllBids.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-500">Waiting for opening bid on this lot...</p>
              ) : (
                <div className="max-h-[430px] space-y-1.5 overflow-y-auto pr-1">
                  {filteredAllBids.map((b, idx) => {
                    const bidder = participants.find((p) => p.id === b.participant_id);
                    const isMine = myParticipant?.id === b.participant_id;
                    const timeStr = new Date(b.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    });
                    return (
                      <div
                        key={b.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                          isMine
                            ? 'border-emerald-500/60 bg-emerald-500/15 font-bold'
                            : idx === 0
                              ? 'border-amber-400/50 bg-amber-400/10 font-bold'
                              : 'border-slate-200 bg-slate-50 dark:border-white/5 dark:bg-black/35'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-slate-900 dark:text-white">
                            {bidder?.is_ai ? bidder.ai_personality : bidder?.manager_name ?? 'Manager'} →{' '}
                            <span className="text-amber-700 dark:text-amber-300">{bidder?.club_name ?? 'Club'}</span>
                            {isMine && (
                              <span className="ml-1.5 rounded bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-black">
                                YOU
                              </span>
                            )}
                            {b.is_auto_bid && <span className="ml-1 text-[10px] text-sky-500">(Auto)</span>}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                            {timeStr} · {b.player_id}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono font-extrabold text-amber-600 dark:text-amber-300">
                          {formatPrice(b.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {rightTab === 'timeline' && (
            <div className="flex h-[500px] flex-col rounded-2xl border border-slate-900/10 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                  Timeline &amp; Room Chat
                </h2>
                {room.host_user_id === userId && (
                  <span className="text-[10px] text-slate-500">Host Moderation ON</span>
                )}
              </div>
              {room.host_user_id === userId && participants.some((p) => !p.is_ai && p.user_id !== userId) && (
                <div className="mb-2 flex flex-wrap gap-1 border-b border-slate-200 pb-2 dark:border-white/10">
                  {participants
                    .filter((p) => !p.is_ai && p.user_id !== userId)
                    .map((hp) => {
                      const isMuted = (room.muted_participant_ids ?? []).includes(hp.id);
                      return (
                        <button
                          key={hp.id}
                          type="button"
                          onClick={() => handleToggleMuteParticipant(hp.id)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                            isMuted
                              ? 'border-rose-500/40 bg-rose-500/15 text-rose-500'
                              : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300'
                          }`}
                        >
                          <Ban className="h-2.5 w-2.5" />
                          {isMuted ? `Unmute ${hp.manager_name}` : `Mute ${hp.manager_name}`}
                        </button>
                      );
                    })}
                </div>
              )}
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
                    <div>
                      <span className="font-bold">{m.sender_name}: </span>
                      <span>{m.content}</span>
                    </div>
                    {m.message_type === 'chat' && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {(['🔥', '👏', '⚡', '💎'] as const).map((emoji) => {
                          const cnt = m.reactions?.[emoji]?.length ?? 0;
                          const reacted = Boolean(userId && m.reactions?.[emoji]?.includes(userId));
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => handleReactMessage(m.id, emoji)}
                              className={`rounded px-1.5 py-0.5 text-[10px] border ${
                                reacted
                                  ? 'border-amber-400 bg-amber-400/20 font-bold'
                                  : 'border-slate-300/60 bg-white/60 dark:border-white/10 dark:bg-black/30'
                              }`}
                            >
                              {emoji} {cnt > 0 ? cnt : ''}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <form onSubmit={sendChat} className="mt-3 flex gap-2 border-t border-slate-900/10 pt-3 dark:border-white/10">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  disabled={Boolean(myParticipant && (room.muted_participant_ids ?? []).includes(myParticipant.id))}
                  placeholder={
                    myParticipant && (room.muted_participant_ids ?? []).includes(myParticipant.id)
                      ? 'You are muted in chat by host'
                      : 'Message managers...'
                  }
                  className="flex-1 rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-400 disabled:opacity-50 dark:border-white/10 dark:bg-black/50 dark:text-white"
                />
                <button type="submit" className="rounded-xl bg-amber-400 px-3 py-2 text-black" aria-label="Send message">
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}

          {rightTab === 'stats' && (
            <div className="space-y-3 rounded-2xl border border-slate-900/10 bg-white/95 p-4 text-xs shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
              <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                <BarChart3 className="h-4 w-4" />
                Auction Statistics &amp; Bid Heatmap
              </h2>
              {(() => {
                const totalBids = allBids.length;
                const soldCount = purchases.length;
                const highestSale = purchases.reduce((max, p) => (p.price > max ? p.price : max), 0);
                const avgPrice = soldCount > 0 ? Math.round(purchases.reduce((s, p) => s + p.price, 0) / soldCount) : 0;
                const bidsByParticipant = new Map<string, number>();
                const bidsByPlayer = new Map<string, number>();
                for (const b of allBids) {
                  bidsByParticipant.set(b.participant_id, (bidsByParticipant.get(b.participant_id) ?? 0) + 1);
                  bidsByPlayer.set(b.player_id, (bidsByPlayer.get(b.player_id) ?? 0) + 1);
                }
                const topBidderEntry = [...bidsByParticipant.entries()].sort((a, b) => b[1] - a[1])[0];
                const topBidder = topBidderEntry ? participants.find((p) => p.id === topBidderEntry[0]) : null;
                const heatmapLots = [...bidsByPlayer.entries()]
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 6);
                const maxHeat = heatmapLots[0]?.[1] ?? 1;

                return (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-slate-100 p-2.5 dark:bg-black/40">
                        <span className="text-[10px] text-slate-500">Total Confirmed Bids</span>
                        <p className="text-base font-black text-slate-900 dark:text-white">{totalBids}</p>
                      </div>
                      <div className="rounded-xl bg-slate-100 p-2.5 dark:bg-black/40">
                        <span className="text-[10px] text-slate-500">Completed Sales</span>
                        <p className="text-base font-black text-emerald-600 dark:text-emerald-400">{soldCount}</p>
                      </div>
                      <div className="rounded-xl bg-slate-100 p-2.5 dark:bg-black/40">
                        <span className="text-[10px] text-slate-500">Highest Sale</span>
                        <p className="text-base font-black text-amber-600 dark:text-amber-300">{formatPrice(highestSale)}</p>
                      </div>
                      <div className="rounded-xl bg-slate-100 p-2.5 dark:bg-black/40">
                        <span className="text-[10px] text-slate-500">Avg Signing Fee</span>
                        <p className="text-base font-black text-sky-600 dark:text-sky-300">{formatPrice(avgPrice)}</p>
                      </div>
                    </div>
                    {topBidder && (
                      <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5">
                        Most Active Bidder: <strong>{topBidder.club_name}</strong> ({topBidderEntry[1]} bids)
                      </div>
                    )}
                    <div className="space-y-1.5 pt-1">
                      <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-rose-500">
                        <Flame className="h-3.5 w-3.5" /> Most Contested Lots (Bid Heatmap)
                      </p>
                      {heatmapLots.length === 0 ? (
                        <p className="text-[11px] text-slate-400">No lot activity yet.</p>
                      ) : (
                        heatmapLots.map(([pid, count]) => {
                          const pName =
                            purchases.find((pur) => pur.player_id === pid)?.player?.common_name ??
                            (currentPlayer?.id === pid ? currentPlayer.common_name : pid);
                          const pct = Math.max(15, Math.round((count / maxHeat) * 100));
                          return (
                            <div key={pid} className="space-y-0.5">
                              <div className="flex justify-between text-[11px]">
                                <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">{pName}</span>
                                <span className="font-mono font-bold text-rose-500">{count} bids</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                                <div className="h-full bg-gradient-to-r from-amber-400 to-rose-500" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          {rightTab === 'fairness' && (
            <div className="space-y-3 rounded-2xl border border-slate-900/10 bg-white/95 p-4 text-xs shadow-sm dark:border-white/10 dark:bg-[#0d111a]/90">
              <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                <ShieldAlert className="h-4 w-4" />
                Auction Fairness &amp; Concurrency Guard
              </h2>
              <p className="text-slate-600 dark:text-zinc-400">
                Every bid is locked via Postgres row-level <code className="text-amber-500">FOR UPDATE</code> transactions to block double purchases, self-outbidding, stale lot bids, and negative budgets.
              </p>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/40">
                <p className="font-bold text-slate-900 dark:text-white">
                  Flagged Suspicious / Throttled Attempts: {(room.fairness_flags ?? []).length}
                </p>
                {(room.fairness_flags ?? []).length === 0 ? (
                  <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-300">Clean auction room — zero anomalies detected.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1 text-[11px] text-rose-600 dark:text-rose-300">
                    {(room.fairness_flags ?? []).slice(-6).map((f, idx) => (
                      <li key={idx}>
                        {new Date(f.at).toLocaleTimeString()} · {f.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Sticky Bottom Quick-Bid Dock */}
      {room.status === 'live' && myParticipant && currentPlayer && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-[#07090d]/95 p-3 backdrop-blur-xl lg:hidden">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
            <div className="text-xs text-white">
              <span className="block font-mono font-black text-amber-300">{formatPrice(hasLeader ? currentHigh : startBid)}</span>
              <span className="text-[10px] text-zinc-400">
                Rem: {formatPrice(myParticipant.budget_remaining)} · {secondsLeft}s
              </span>
            </div>
            <div className="flex gap-1.5">
              {[1, 5, 10, 25].map((d) => {
                const amt = hasLeader ? currentHigh + d : startBid + (d === 1 ? 0 : d);
                const dis =
                  bidSubmitting || amt < minNextBid || room.highest_bidder_slot_id === myParticipant.id || myParticipant.budget_remaining < amt;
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
              <h3 className="text-base font-black text-slate-900 dark:text-white">Switch Club by Division</h3>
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

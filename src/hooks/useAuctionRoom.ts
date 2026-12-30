'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { evaluateLiveAuctionAdvice } from '@/lib/ai/scout-engine';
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

export type BidStateBadge =
  | 'IDLE'
  | 'BID_SUBMITTED'
  | 'BID_ACCEPTED'
  | 'HIGHEST_BIDDER'
  | 'OUTBID'
  | 'AUCTION_SOLD'
  | 'AUCTION_UNSOLD';

export function useAuctionRoom(
  roomCode: string,
  soundEnabled: boolean,
  soundVolume: number,
  formatPrice: (eurM: number, opts?: { includeBaseWhenConverted?: boolean }) => string,
) {
  const router = useRouter();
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
  const [bidSearch, setBidSearch] = useState('');
  const [aiCommentary, setAiCommentary] = useState<string | null>(null);
  const [pricePulse, setPricePulse] = useState(false);
  const [toastAlert, setToastAlert] = useState<{ tone: 'warn' | 'info' | 'good'; text: string } | null>(null);
  const [selectedReauctionIds, setSelectedReauctionIds] = useState<string[]>([]);
  const [settledOverlay, setSettledOverlay] = useState<{ key: string; snap: SettledLotSnapshot } | null>(null);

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

      if (nextRoom?.status === 'live' && nextRoom.round_ends_at) {
        const syncedNow = Date.now() + serverOffsetMsRef.current;
        setSecondsLeft(Math.max(0, Math.ceil((Date.parse(nextRoom.round_ends_at) - syncedNow) / 1000)));
      }

      const snap = nextRoom?.last_settled_lot;
      if (snap && snap.player_id) {
        const snapKey = `${snap.lot_number}:${snap.player_id}:${snap.settled_at}`;
        if (!initialSnapshotSeenRef.current) {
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

  useEffect(() => {
    if (!settledOverlay) return;
    const t = window.setTimeout(() => setSettledOverlay(null), 2200);
    return () => window.clearTimeout(t);
  }, [settledOverlay?.key]);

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

  useEffect(() => {
    if (!room) return;
    if (room.current_bid > prevBidRef.current && room.current_bid > 0) {
      setPricePulse(true);
      const t = setTimeout(() => setPricePulse(false), 650);
      if (myParticipant && prevLeaderRef.current === myParticipant.id && room.highest_bidder_slot_id !== myParticipant.id) {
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
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setReconnecting(true);
        else if (status === 'SUBSCRIBED') setReconnecting(false);
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [room?.id, fetchState]);

  const roundEndsAtRef = useRef<string | null>(null);
  roundEndsAtRef.current = room?.round_ends_at ?? null;
  const roomStateSigRef = useRef<string>('');
  roomStateSigRef.current = room
    ? `${room.status}:${room.current_player_id ?? ''}:${room.current_bid}:${room.highest_bidder_slot_id ?? ''}`
    : '';
  const roomStatus = room?.status ?? null;

  useEffect(() => {
    if (roomStatus === 'paused') {
      const pausedPoll = setInterval(() => fetchState(), 2500);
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

  async function postRoomAction(payload: Record<string, unknown>, errorFallback: string) {
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) setError(d.error || errorFallback);
    await fetchState();
    return { res, d };
  }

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
    await postRoomAction({ action: 'join' }, 'Could not join room');
  }

  const handleClubChange = (club_id: string) => postRoomAction({ action: 'select_club', club_id }, 'Could not switch club');
  const handleToggleReady = () => postRoomAction({ action: 'toggle_ready' }, 'Could not update ready status');
  const handleUpdateRoomSettings = (patch: {
    visibility?: 'public' | 'private';
    countdown_seconds?: number;
    bid_increment?: number;
    round_mode?: 'mixed' | 'positional_rounds';
  }) => postRoomAction({ action: 'update_settings', ...patch }, 'Update failed');

  async function handleStartAuction() {
    userInteractedRef.current = true;
    await postRoomAction({ action: 'start' }, 'Could not start auction');
  }

  const handlePauseAuction = () => postRoomAction({ action: 'pause' }, 'Could not pause auction');
  const handleResumeAuction = () => postRoomAction({ action: 'resume' }, 'Could not resume auction');

  async function handleMoveQueueItem(idx: number, dir: -1 | 1) {
    if (!room?.player_queue) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= room.player_queue.length) return;
    const arr = [...room.player_queue];
    [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
    await postRoomAction({ action: 'update_queue', player_queue: arr }, 'Could not update queue');
  }

  const handleToggleFeatured = (player_id: string) =>
    postRoomAction({ action: 'toggle_featured', player_id }, 'Could not mark featured lot');

  const handleToggleMuteParticipant = (participant_id: string) =>
    postRoomAction({ action: 'mute_participant', participant_id }, 'Could not update chat mute');

  async function handleReactMessage(messageId: string, emoji: '🔥' | '👏' | '⚡' | '💎') {
    await fetch(`/api/rooms/${roomCode}/chat`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message_id: messageId, emoji }),
    });
    await fetchState();
  }

  async function handleStartReauction() {
    if (selectedReauctionIds.length === 0) return;
    userInteractedRef.current = true;
    const { res } = await postRoomAction({ action: 'reauction', player_ids: selectedReauctionIds }, 'Could not start re-auction');
    if (res.ok) setSelectedReauctionIds([]);
  }

  async function handleRematch() {
    const res = await fetch(`/api/rooms/${roomCode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'rematch' }),
    });
    const d = await res.json();
    if (res.ok && d.room_code) router.push(`/auction/${d.room_code}`);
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
      if (!res.ok) setError(d.error || 'Bid rejected by server');
      else setJustAcceptedLotId(targetPlayerId);
      await fetchState();
    } finally {
      setBidSubmitting(false);
    }
  }

  const startBid = room?.lot_starting_bid || room?.config?.starting_bid || 8;
  const inc = Math.max(1, room?.config?.bid_increment ?? 1);
  const currentHigh = room?.current_bid ?? 0;
  const hasLeader = Boolean(room?.highest_bidder_slot_id && currentHigh > 0);
  const minNextBid = hasLeader ? currentHigh + inc : startBid;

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
    const { res } = await postRoomAction({ action: 'set_auto_bid', auto_bid_max: val }, 'Failed to set auto-bid');
    if (res.ok) {
      setToastAlert({ tone: 'good', text: val === null ? 'Private Auto-Bid cleared.' : `Private Auto-Max set to ${formatPrice(val)}.` });
    }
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

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const myPurchases = useMemo(
    () => (myParticipant ? purchases.filter((p) => p.participant_id === myParticipant.id) : []),
    [purchases, myParticipant],
  );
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

  const auctionAdvice = useMemo(() => {
    if (!myParticipant || !currentPlayer) return null;
    const maxSquad = room?.config?.squad_size ?? 15;
    if (myPurchases.length >= maxSquad) {
      return { tone: 'warn' as const, verdict: 'Pass Recommended', text: 'Squad limit already full.', budgetImpact: '', alternatives: [] };
    }
    const owned = myPurchases.map((p) => p.player).filter((p): p is Player => Boolean(p));
    const live = evaluateLiveAuctionAdvice({
      currentPlayer,
      currentBid: room?.current_bid ?? startBid,
      nextValidBid: minNextBid,
      budgetRemaining: myParticipant.budget_remaining,
      squadCount: myPurchases.length,
      squadCap: maxSquad,
      ownedPlayers: owned,
      poolCandidates: queuePreviewPlayers,
      reservePerRemainingSlot: Math.max(4, Math.floor(startBid * 0.6)),
    });
    const tone: 'good' | 'warn' | 'neutral' =
      live.verdict === 'Strong Value'
        ? 'good'
        : live.verdict === 'Pass Recommended' || live.verdict === 'Caution — Expensive'
          ? 'warn'
          : 'neutral';
    return {
      tone,
      verdict: live.verdict,
      text: `${live.price_assessment} ${live.squad_need_assessment}`,
      budgetImpact: live.budget_impact,
      alternatives: live.alternatives,
    };
  }, [myParticipant, currentPlayer, myPurchases, room?.config?.squad_size, room?.current_bid, startBid, minNextBid, queuePreviewPlayers]);

  const filteredAllBids = useMemo(() => {
    const q = bidSearch.trim().toLowerCase();
    const src = room?.status === 'live' && !q ? bids : allBids;
    if (!q) return src.slice(0, 25);
    return src.filter((b) => {
      const p = participants.find((x) => x.id === b.participant_id);
      return p?.manager_name.toLowerCase().includes(q) || p?.club_name.toLowerCase().includes(q) || b.player_id.toLowerCase().includes(q);
    });
  }, [bidSearch, room?.status, bids, allBids, participants]);

  return {
    room,
    participants,
    purchases,
    bids,
    allBids,
    messages,
    rankings,
    currentPlayer,
    unsoldPlayers,
    queuePreviewPlayers,
    myParticipant,
    clubs,
    leagues,
    watchlist,
    userId,
    loading,
    error,
    reconnecting,
    copied,
    setCopied,
    secondsLeft,
    customBidInput,
    setCustomBidInput,
    autoBidInput,
    setAutoBidInput,
    chatInput,
    setChatInput,
    inspectSlotId,
    setInspectSlotId,
    bidSubmitting,
    bidSearch,
    setBidSearch,
    aiCommentary,
    pricePulse,
    toastAlert,
    setToastAlert,
    selectedReauctionIds,
    setSelectedReauctionIds,
    settledOverlay,
    setSettledOverlay,
    fetchState,
    clubMap,
    startBid,
    currentHigh,
    hasLeader,
    minNextBid,
    myPurchases,
    myLatestBidOnLot,
    bidStatus,
    myMissingPositions,
    auctionAdvice,
    filteredAllBids,
    handleJoinRoom,
    handleClubChange,
    handleToggleReady,
    handleUpdateRoomSettings,
    handleStartAuction,
    handlePauseAuction,
    handleResumeAuction,
    handleMoveQueueItem,
    handleToggleFeatured,
    handleToggleMuteParticipant,
    handleReactMessage,
    handleStartReauction,
    handleRematch,
    placeBid,
    handleCustomBid,
    saveAutoBid,
    sendChat,
  };
}

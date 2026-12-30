'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Check, Copy, Download, Pause, Play, Trophy } from 'lucide-react';
import { AuctionCompletedSubPanels, InspectedVaultRoster } from '@/components/auction/AuctionCompletedPanels';
import { AuctionHeaderBar } from '@/components/auction/AuctionHeaderBar';
import { AuctionLeftTracker } from '@/components/auction/AuctionLeftTracker';
import { AuctionLiveStage } from '@/components/auction/AuctionLiveStage';
import { AuctionLobbyControls } from '@/components/auction/AuctionLobbyControls';
import { AuctionOverlaysAndDrawers } from '@/components/auction/AuctionOverlays';
import { AuctionRightSidebar } from '@/components/auction/AuctionRightSidebar';
import { useThemeArt } from '@/components/ThemeArtProvider';
import { useAuctionRoom, type BidStateBadge } from '@/hooks/useAuctionRoom';
import { downloadAuctionSummaryPng, downloadPurchaseCardPng } from '@/lib/auction-png';
import type { Player } from '@/types/football';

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
  const roomCode = (code ?? '').toUpperCase();
  const { artStyle, toggleArtStyle, soundEnabled, setSoundEnabled, soundVolume, setSoundVolume, currency, formatPrice, fxSnapshot } =
    useThemeArt();

  const [showClubModal, setShowClubModal] = useState(false);
  const [showTrackerDrawer, setShowTrackerDrawer] = useState(true);
  const [showWatchlistDrawer, setShowWatchlistDrawer] = useState(false);
  const [rightTab, setRightTab] = useState<'bids' | 'timeline' | 'stats' | 'fairness'>('bids');
  const [replayIndex, setReplayIndex] = useState<number>(0);

  const state = useAuctionRoom(roomCode, soundEnabled, soundVolume, formatPrice);
  const {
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
  } = state;

  const highestBidder = participants.find((p) => p.id === room?.highest_bidder_slot_id) ?? null;
  const highestBidderClub = highestBidder?.club_id ? clubMap.get(highestBidder.club_id) : undefined;
  const currentWatchTarget = useMemo(
    () => (currentPlayer ? watchlist.find((w) => w.player_id === currentPlayer.id) ?? null : null),
    [watchlist, currentPlayer],
  );
  const orderedReplayPurchases = useMemo(() => [...purchases].sort((a, b) => a.lot_number - b.lot_number), [purchases]);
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

  function copyInvite() {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function copyShareResult() {
    const summary = `Football Universe 5.0 Auction Results (${room?.name} · #${room?.room_code}): ${rankings
      .slice(0, 3)
      .map((r) => `#${r.overall_rank} ${participants.find((p) => p.id === r.participant_id)?.club_name ?? 'Club'}`)
      .join(' | ')} — ${window.location.href}`;
    navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function exportPurchaseCardPng(player: Player, buyerClubName: string, priceEurM: number) {
    downloadPurchaseCardPng(player, buyerClubName, priceEurM, roomCode, formatPrice);
  }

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
      <AuctionOverlaysAndDrawers
        toastAlert={toastAlert}
        onDismissToast={() => setToastAlert(null)}
        settledOverlay={settledOverlay}
        settledClub={settledClub}
        onDismissSettled={() => setSettledOverlay(null)}
        showWatchlistDrawer={showWatchlistDrawer}
        watchlist={watchlist}
        showClubModal={showClubModal}
        onCloseClubModal={() => setShowClubModal(false)}
        myParticipant={myParticipant}
        clubs={clubs}
        leagues={leagues}
        onSelectClub={handleClubChange}
        room={room}
        currentPlayer={currentPlayer}
        hasLeader={hasLeader}
        currentHigh={currentHigh}
        startBid={startBid}
        secondsLeft={secondsLeft}
        bidSubmitting={bidSubmitting}
        minNextBid={minNextBid}
        onPlaceBid={placeBid}
        formatPrice={formatPrice}
      />

      <AuctionHeaderBar
        room={room}
        userId={userId}
        myParticipant={myParticipant}
        allHumansTaken={allHumansTaken}
        reconnecting={reconnecting}
        artStyle={artStyle}
        toggleArtStyle={toggleArtStyle}
        soundEnabled={soundEnabled}
        setSoundEnabled={setSoundEnabled}
        soundVolume={soundVolume}
        setSoundVolume={setSoundVolume}
        showWatchlistDrawer={showWatchlistDrawer}
        setShowWatchlistDrawer={setShowWatchlistDrawer}
        watchlistCount={watchlist.length}
        copied={copied}
        onRefresh={fetchState}
        onCopyInvite={copyInvite}
        onJoinRoom={handleJoinRoom}
        onStartAuction={handleStartAuction}
        onPauseAuction={handlePauseAuction}
        onResumeAuction={handleResumeAuction}
        onRematch={handleRematch}
      />

      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-200">{error}</div>}

      <div className="grid gap-5 lg:grid-cols-12">
        <AuctionLeftTracker
          room={room}
          participants={participants}
          purchases={purchases}
          myParticipant={myParticipant}
          myPurchases={myPurchases}
          myMissingPositions={myMissingPositions}
          clubMap={clubMap}
          inspectSlotId={inspectSlotId}
          setInspectSlotId={setInspectSlotId}
          showTrackerDrawer={showTrackerDrawer}
          setShowTrackerDrawer={setShowTrackerDrawer}
          formatPrice={formatPrice}
        />

        <div className="space-y-5 lg:col-span-5">
          {room.status === 'lobby' && (
            <AuctionLobbyControls
              room={room}
              userId={userId}
              myParticipant={myParticipant}
              participants={participants}
              clubs={clubs}
              leagues={leagues}
              queuePreviewPlayers={queuePreviewPlayers}
              currency={currency}
              copied={copied}
              onCopyInvite={copyInvite}
              onUpdateSettings={handleUpdateRoomSettings}
              onToggleReady={handleToggleReady}
              onClubChange={handleClubChange}
              onOpenClubModal={() => setShowClubModal(true)}
              onToggleFeatured={handleToggleFeatured}
              onMoveQueueItem={handleMoveQueueItem}
              formatPrice={formatPrice}
            />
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
            <AuctionLiveStage
              room={room}
              currentPlayer={currentPlayer}
              bidsCount={bids.length}
              badgeCfg={badgeCfg}
              secondsLeft={secondsLeft}
              currentWatchTarget={currentWatchTarget}
              pricePulse={pricePulse}
              hasLeader={hasLeader}
              currentHigh={currentHigh}
              startBid={startBid}
              highestBidder={highestBidder}
              highestBidderClub={highestBidderClub}
              myParticipant={myParticipant}
              myLatestBidOnLot={myLatestBidOnLot}
              minNextBid={minNextBid}
              aiCommentary={aiCommentary}
              auctionAdvice={auctionAdvice}
              myMissingPositions={myMissingPositions}
              bidSubmitting={bidSubmitting}
              customBidInput={customBidInput}
              setCustomBidInput={setCustomBidInput}
              autoBidInput={autoBidInput}
              setAutoBidInput={setAutoBidInput}
              currency={currency}
              isFxFallback={fxSnapshot.isFallback}
              allHumansTaken={allHumansTaken}
              onPlaceBid={placeBid}
              onCustomBid={handleCustomBid}
              onSaveAutoBid={saveAutoBid}
              onJoinRoom={handleJoinRoom}
              formatPrice={formatPrice}
            />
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
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={copyShareResult}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-200"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Results Copied' : 'Share Results'}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadAuctionSummaryPng(room, rankings, participants, purchases, topPurchase)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-700 dark:text-sky-200"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Result PNG
                  </button>
                </div>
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

              <AuctionCompletedSubPanels
                room={room}
                userId={userId}
                participants={participants}
                rankings={rankings}
                orderedReplayPurchases={orderedReplayPurchases}
                replayIndex={replayIndex}
                setReplayIndex={setReplayIndex}
                unsoldPlayers={unsoldPlayers}
                selectedReauctionIds={selectedReauctionIds}
                setSelectedReauctionIds={setSelectedReauctionIds}
                onStartReauction={handleStartReauction}
                formatPrice={formatPrice}
              />
            </div>
          )}

          <InspectedVaultRoster
            inspectedSlot={inspectedSlot}
            inspectedPurchases={inspectedPurchases}
            formatPrice={formatPrice}
            onDownloadCard={exportPurchaseCardPng}
          />
        </div>

        <AuctionRightSidebar
          room={room}
          userId={userId}
          myParticipant={myParticipant}
          participants={participants}
          allBids={allBids}
          filteredAllBids={filteredAllBids}
          purchases={purchases}
          messages={messages}
          currentPlayer={currentPlayer}
          rightTab={rightTab}
          setRightTab={setRightTab}
          bidSearch={bidSearch}
          setBidSearch={setBidSearch}
          chatInput={chatInput}
          setChatInput={setChatInput}
          sendChat={sendChat}
          onToggleMuteParticipant={handleToggleMuteParticipant}
          onReactMessage={handleReactMessage}
          formatPrice={formatPrice}
        />
      </div>
    </div>
  );
}

import { NextRequest, NextResponse } from 'next/server';
import { evaluateAIBidDecision } from '@/lib/ai/bidding-engine';
import { computeRoomRankings } from '@/lib/ai/tactical-engine';
import { createAdminClient } from '@/lib/supabase/admin';
import type { AuctionRoom, Player, RoomParticipant } from '@/types/football';

export async function POST(_req: NextRequest, context: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await context.params;
    const roomCode = code.toUpperCase();
    const admin = createAdminClient();

    const { data: roomData } = await admin.from('auction_rooms').select('*').eq('room_code', roomCode).maybeSingle();
    if (!roomData) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

    const room = roomData as AuctionRoom;
    if (room.status !== 'live') {
      return NextResponse.json({
        ok: true,
        status: room.status,
        action: room.status === 'paused' ? 'paused' : 'noop',
        state: {
          status: room.status,
          current_player_id: room.current_player_id,
          current_bid: room.current_bid,
          highest_bidder_slot_id: room.highest_bidder_slot_id,
        },
      });
    }

    const nowMs = Date.now();
    const endsMs = room.round_ends_at ? new Date(room.round_ends_at).getTime() : nowMs + 20000;

    // 1. Settle lot if countdown expired
    if (nowMs >= endsMs) {
      const { data: settleRes, error: settleErr } = await admin.rpc('settle_current_lot', {
        p_room_id: room.id,
        p_force: false,
      });
      if (settleErr) {
        return NextResponse.json({ error: settleErr.message }, { status: 500 });
      }

      // Reset auto_bid_max on all participants when moving to next lot
      await admin.from('room_participants').update({ auto_bid_max: null }).eq('room_id', room.id);

      // Post social purchase announcement for human winners
      const settledSnap = settleRes?.settled_lot as
        | { winner_slot_id?: string | null; player_id?: string | null; price?: number | null }
        | undefined;
      if (settleRes?.outcome === 'sold' && settledSnap?.winner_slot_id && settledSnap?.player_id) {
        const [{ data: winnerPart }, { data: soldPlayer }] = await Promise.all([
          admin
            .from('room_participants')
            .select('user_id, is_ai, club_id, club_name, manager_name')
            .eq('id', settledSnap.winner_slot_id)
            .maybeSingle(),
          admin.from('players').select('common_name').eq('id', settledSnap.player_id).maybeSingle(),
        ]);
        if (winnerPart && !winnerPart.is_ai && winnerPart.user_id && soldPlayer) {
          await admin.from('community_feed').insert({
            user_id: winnerPart.user_id,
            event_type: 'purchase',
            club_name: winnerPart.club_name,
            title: `Signed ${soldPlayer.common_name}`,
            detail: `${winnerPart.club_name} (${winnerPart.manager_name}) secured ${soldPlayer.common_name} in Room ${room.room_code} for €${settledSnap.price ?? 0}M.`,
            metadata: {
              room_code: room.room_code,
              player_id: settledSnap.player_id,
              price: settledSnap.price ?? 0,
            },
          });
        }
      }

      // Compute final rankings & awards if auction completed
      if (settleRes?.status === 'completed') {
        const [{ data: parts }, { data: purchases }] = await Promise.all([
          admin.from('room_participants').select('*').eq('room_id', room.id),
          admin.from('purchases').select('participant_id, player_id, price').eq('room_id', room.id),
        ]);
        const purchasedIds = [...new Set((purchases ?? []).map((p) => p.player_id).filter(Boolean))];
        const { data: players } = purchasedIds.length
          ? await admin.from('players').select('*').in('id', purchasedIds)
          : { data: [] };
        const pMap = new Map((players ?? []).map((p) => [p.id, p as Player]));
        const ranks = computeRoomRankings(room.config, (parts ?? []) as RoomParticipant[], purchases ?? [], pMap);
        await admin.from('rankings').upsert(ranks, { onConflict: 'room_id,participant_id' });
      }

      return NextResponse.json({ ok: true, action: 'settled', settleRes });
    }

    const stateSig = {
      status: room.status,
      current_player_id: room.current_player_id,
      current_bid: room.current_bid,
      highest_bidder_slot_id: room.highest_bidder_slot_id,
    };

    // 2. Otherwise evaluate human auto-bids & smarter AI manager bids
    if (!room.current_player_id) {
      return NextResponse.json({ ok: true, action: 'idle', state: stateSig });
    }

    const [{ data: parts }, { data: purchases }, { data: currentPlayer }, { data: recentBids }] = await Promise.all([
      admin.from('room_participants').select('*').eq('room_id', room.id),
      admin.from('purchases').select('participant_id, player_id, player:players(*)').eq('room_id', room.id),
      admin.from('players').select('*').eq('id', room.current_player_id).maybeSingle(),
      admin
        .from('bids')
        .select('created_at')
        .eq('room_id', room.id)
        .eq('player_id', room.current_player_id)
        .order('created_at', { ascending: false })
        .limit(1),
    ]);

    if (!currentPlayer) return NextResponse.json({ ok: true, action: 'no-player', state: stateSig });

    const lastBidMs = recentBids?.[0]?.created_at ? new Date(recentBids[0].created_at).getTime() : 0;
    if (lastBidMs && nowMs - lastBidMs < 1800) {
      return NextResponse.json({ ok: true, action: 'cooldown', state: stateSig });
    }

    const startBid = room.lot_starting_bid || room.config?.starting_bid || 8;
    const inc = Math.max(1, room.config?.bid_increment ?? 1);
    const nextBid = room.current_bid === 0 || !room.highest_bidder_slot_id ? startBid : room.current_bid + inc;

    // 2a. Check human auto-bidder first (private max bid checked server-side only)
    const autoHuman = ((parts ?? []) as RoomParticipant[]).find(
      (p) =>
        !p.is_ai &&
        p.id !== room.highest_bidder_slot_id &&
        p.auto_bid_max !== null &&
        p.auto_bid_max >= nextBid &&
        p.budget_remaining >= nextBid,
    );

    if (autoHuman) {
      const { data: bidRes } = await admin.rpc('place_auction_bid', {
        p_room_id: room.id,
        p_participant_id: autoHuman.id,
        p_player_id: room.current_player_id,
        p_amount: nextBid,
        p_is_auto: true,
      });
      return NextResponse.json({ ok: true, action: 'human_auto_bid', bidRes });
    }

    // 2b. Evaluate all eligible AI strategists with explainable reasoning
    const aiParts = ((parts ?? []) as RoomParticipant[]).filter(
      (p) => p.is_ai && p.id !== room.highest_bidder_slot_id && p.budget_remaining >= nextBid,
    );

    const evaluations = aiParts.map((ai) => {
      const owned = (purchases ?? [])
        .filter((pur) => pur.participant_id === ai.id)
        .map((pur) => (pur as unknown as { player: Player }).player)
        .filter(Boolean);
      const evalRes = evaluateAIBidDecision({
        participant: ai,
        player: currentPlayer as Player,
        room,
        ownedPlayers: owned,
        nextBid,
      });
      return { ai, ...evalRes, surplus: evalRes.ceiling - nextBid };
    });

    const interested = evaluations.filter((x) => x.shouldBid && x.surplus >= 0).sort((a, b) => b.surplus - a.surplus);

    if (interested.length > 0) {
      const pick = interested[Math.random() < 0.78 || interested.length === 1 ? 0 : 1];
      // Smart tactical increment so AI bids decisively without stalling marquee lots
      const stepBoost =
        pick.surplus >= 40
          ? Math.max(inc, 15)
          : pick.surplus >= 18
            ? Math.max(inc, 8)
            : pick.surplus >= 8
              ? Math.max(inc, 3)
              : inc;
      const smartAmount = Math.min(pick.ai.budget_remaining, pick.ceiling, nextBid + (stepBoost - inc));
      const { data: bidRes } = await admin.rpc('place_auction_bid', {
        p_room_id: room.id,
        p_participant_id: pick.ai.id,
        p_player_id: room.current_player_id,
        p_amount: Math.max(nextBid, smartAmount),
        p_is_auto: true,
      });
      return NextResponse.json({
        ok: true,
        action: 'ai_bid',
        manager: pick.ai.club_name,
        ai_commentary: `${pick.ai.club_name} (${pick.ai.ai_personality}): "${pick.reason}"`,
        bidRes,
      });
    }

    const samplePass = evaluations[0];
    return NextResponse.json({
      ok: true,
      action: 'no_ai_interest',
      state: stateSig,
      ai_commentary: samplePass ? `${samplePass.ai.club_name}: "${samplePass.reason}"` : undefined,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Tick failed' }, { status: 500 });
  }
}

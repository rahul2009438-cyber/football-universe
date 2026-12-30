import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  try {
    const rl = checkRateLimit(`vault_get:${getClientIp(req)}`, 90, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { searchParams } = new URL(req.url);
    const roomCode = (searchParams.get('room_code') ?? '').trim().toUpperCase();
    const ownershipQ = (searchParams.get('ownership_q') ?? '').trim().replace(/[,()]/g, ' ').trim();
    const targetUserId = searchParams.get('user_id');

    const admin = createAdminClient();

    // 1. Player Ownership Search across public & participating rooms
    if (ownershipQ.length >= 2) {
      const { data: matchedPlayers } = await admin
        .from('players')
        .select('id, common_name, position, nationality_code, base_auction_value')
        .or(`common_name.ilike.%${ownershipQ}%,full_name.ilike.%${ownershipQ}%`)
        .limit(10);
      const pIds = (matchedPlayers ?? []).map((p) => p.id);
      if (pIds.length === 0) {
        return NextResponse.json({ ownershipResults: [] });
      }

      const { data: purRows } = await admin
        .from('purchases')
        .select('id, price, lot_number, purchased_at, player_id, room_id, participant_id')
        .in('player_id', pIds)
        .order('purchased_at', { ascending: false })
        .limit(40);

      const roomIds = [...new Set((purRows ?? []).map((r) => r.room_id))];
      const partIds = [...new Set((purRows ?? []).map((r) => r.participant_id))];
      const [{ data: rms }, { data: pts }] = await Promise.all([
        roomIds.length ? admin.from('auction_rooms').select('id, room_code, name, visibility, host_user_id').in('id', roomIds) : { data: [] },
        partIds.length ? admin.from('room_participants').select('id, manager_name, club_name, club_id, is_ai, user_id').in('id', partIds) : { data: [] },
      ]);
      const rmMap = new Map((rms ?? []).map((r) => [r.id, r]));
      const ptMap = new Map((pts ?? []).map((p) => [p.id, p]));
      const plMap = new Map((matchedPlayers ?? []).map((p) => [p.id, p]));

      const ownershipResults = (purRows ?? [])
        .filter((pur) => {
          const rm = rmMap.get(pur.room_id);
          if (!rm) return false;
          if (rm.visibility === 'public') return true;
          return user && (rm.host_user_id === user.id || ptMap.get(pur.participant_id)?.user_id === user.id);
        })
        .map((pur) => {
          const rm = rmMap.get(pur.room_id);
          const pt = ptMap.get(pur.participant_id);
          const pl = plMap.get(pur.player_id);
          return {
            purchase_id: pur.id,
            price: pur.price,
            lot_number: pur.lot_number,
            purchased_at: pur.purchased_at,
            player: pl,
            room_code: rm?.room_code,
            room_name: rm?.name,
            club_name: pt?.club_name,
            club_id: pt?.club_id,
            manager_name: pt?.manager_name,
            is_ai: pt?.is_ai ?? false,
          };
        });

      return NextResponse.json({ ownershipResults });
    }

    // 2. Room-wide Club Squad Dashboard (all 10 clubs + their purchased vaults)
    if (roomCode) {
      const { data: room } = await admin.from('auction_rooms').select('*').eq('room_code', roomCode).maybeSingle();
      if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

      const [{ data: participants }, { data: purchases }] = await Promise.all([
        admin.from('room_participants').select('*').eq('room_id', room.id).order('slot_number', { ascending: true }),
        admin
          .from('purchases')
          .select('*, player:players(*)')
          .eq('room_id', room.id)
          .order('purchased_at', { ascending: false }),
      ]);

      if (room.visibility === 'private') {
        const isMember = Boolean(
          user &&
            (room.host_user_id === user.id || (participants ?? []).some((p) => p.user_id === user.id)),
        );
        if (!isMember) {
          return NextResponse.json({ error: 'Private auction room vault requires membership' }, { status: 403 });
        }
      }

      const safeParts = (participants ?? []).map((p) => ({
        ...p,
        auto_bid_max: null,
      }));
      return NextResponse.json({
        room,
        participants: safeParts,
        purchases: purchases ?? [],
      });
    }

    // 3. Individual Manager Club Vaults across all joined auction rooms (supports public share when targetUserId provided)
    const effectiveUserId = targetUserId || user?.id;
    if (!effectiveUserId) {
      return NextResponse.json({ signedIn: false, vaults: [], allPurchases: [], shareableIdentity: null });
    }

    const viewingOtherUser = Boolean(targetUserId && targetUserId !== user?.id);
    if (viewingOtherUser && targetUserId) {
      const [{ data: anyIdentity }, { data: prof }] = await Promise.all([
        admin.from('club_identities').select('is_public').eq('user_id', targetUserId).maybeSingle(),
        admin.from('profiles').select('id, is_public').eq('id', targetUserId).maybeSingle(),
      ]);
      const explicitlyPrivate =
        anyIdentity?.is_public === false || (!anyIdentity && prof?.is_public === false);
      if (explicitlyPrivate || (!anyIdentity && !prof)) {
        return NextResponse.json({ error: 'Club profile not found or private' }, { status: 404 });
      }
    }

    const { data: myParts } = await admin
      .from('room_participants')
      .select('*')
      .eq('user_id', effectiveUserId)
      .order('last_seen_at', { ascending: false });

    const partIds = (myParts ?? []).map((p) => p.id);
    const roomIds = [...new Set((myParts ?? []).map((p) => p.room_id))];

    const [{ data: rooms }, { data: purchases }, { data: identity }, { data: profile }] = await Promise.all([
      roomIds.length ? admin.from('auction_rooms').select('*').in('id', roomIds) : { data: [] },
      partIds.length
        ? admin.from('purchases').select('*, player:players(*)').in('participant_id', partIds).order('purchased_at', { ascending: false })
        : { data: [] },
      admin.from('club_identities').select('*').eq('user_id', effectiveUserId).maybeSingle(),
      admin.from('profiles').select('id, display_name, username, bio, preferred_club_id').eq('id', effectiveUserId).maybeSingle(),
    ]);

    const roomMap = new Map((rooms ?? []).map((r) => [r.id, r]));
    const visibleParts = (myParts ?? []).filter((part) => {
      if (!viewingOtherUser) return true;
      const r = roomMap.get(part.room_id);
      return r?.visibility === 'public';
    });
    const visiblePartIds = new Set(visibleParts.map((p) => p.id));
    const vaults = visibleParts.map((part) => {
      const room = roomMap.get(part.room_id);
      const roomPurchases = (purchases ?? []).filter((p) => p.participant_id === part.id && visiblePartIds.has(p.participant_id));
      const prices = roomPurchases.map((p) => p.price);
      const totalSpent = prices.reduce((s, v) => s + v, 0);
      return {
        participant: { ...part, auto_bid_max: null },
        room: room ? { id: room.id, room_code: room.room_code, name: room.name, status: room.status, mode: room.mode, config: room.config } : null,
        purchases: roomPurchases,
        stats: {
          count: roomPurchases.length,
          totalSpent,
          remainingBudget: part.budget_remaining,
          startingBudget: part.budget_starting,
          avgPrice: prices.length ? Math.round((totalSpent / prices.length) * 10) / 10 : 0,
          highestPurchase: prices.length ? Math.max(...prices) : 0,
          lowestPurchase: prices.length ? Math.min(...prices) : 0,
        },
      };
    });

    return NextResponse.json({
      signedIn: Boolean(user),
      isOwner: Boolean(user && user.id === effectiveUserId),
      profile: profile ?? null,
      identity: identity ?? null,
      vaults,
      allPurchases: (purchases ?? []).filter((p) => visiblePartIds.has(p.participant_id)),
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Vault lookup failed' }, { status: 500 });
  }
}

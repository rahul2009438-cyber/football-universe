import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const playerId = (searchParams.get('player_id') ?? '').trim();
    if (!playerId) return NextResponse.json({ error: 'player_id required' }, { status: 400 });

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const admin = createAdminClient();

    const [{ data: player }, { data: purchases }, { data: activeRooms }] = await Promise.all([
      admin.from('players').select('id, common_name, base_auction_value, position').eq('id', playerId).maybeSingle(),
      admin
        .from('purchases')
        .select('id, price, lot_number, purchased_at, room_id, participant_id')
        .eq('player_id', playerId)
        .order('purchased_at', { ascending: false })
        .limit(30),
      admin
        .from('auction_rooms')
        .select('id, room_code, name, status, visibility, current_player_id, player_queue, unsold_queue')
        .in('status', ['live', 'lobby', 'paused'])
        .limit(30),
    ]);

    if (!player) return NextResponse.json({ error: 'Player not found' }, { status: 404 });

    const roomIds = [...new Set((purchases ?? []).map((p) => p.room_id))];
    const partIds = [...new Set((purchases ?? []).map((p) => p.participant_id))];
    const [{ data: rooms }, { data: parts }] = await Promise.all([
      roomIds.length ? admin.from('auction_rooms').select('id, room_code, name, visibility, host_user_id').in('id', roomIds) : { data: [] },
      partIds.length ? admin.from('room_participants').select('id, club_name, manager_name, user_id').in('id', partIds) : { data: [] },
    ]);

    const roomMap = new Map((rooms ?? []).map((r) => [r.id, r]));
    const partMap = new Map((parts ?? []).map((p) => [p.id, p]));

    const visibleSales = (purchases ?? [])
      .filter((pur) => {
        const rm = roomMap.get(pur.room_id);
        if (!rm) return false;
        if (rm.visibility === 'public') return true;
        return Boolean(user && (rm.host_user_id === user.id || partMap.get(pur.participant_id)?.user_id === user.id));
      })
      .map((pur) => {
        const rm = roomMap.get(pur.room_id);
        const pt = partMap.get(pur.participant_id);
        return {
          id: pur.id,
          price: pur.price,
          purchased_at: pur.purchased_at,
          room_code: rm?.room_code,
          room_name: rm?.name,
          club_name: pt?.club_name ?? 'Club',
          manager_name: pt?.manager_name ?? 'Manager',
        };
      });

    const prices = visibleSales.map((s) => s.price);
    const avgAuctionPrice = prices.length > 0 ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : null;

    // Availability intelligence across visible active rooms
    const liveAvailability = (activeRooms ?? [])
      .filter((r) => r.visibility === 'public' || (user && r.visibility === 'private'))
      .filter(
        (r) =>
          r.current_player_id === playerId ||
          (Array.isArray(r.player_queue) && r.player_queue.includes(playerId)) ||
          (Array.isArray(r.unsold_queue) && r.unsold_queue.includes(playerId)),
      )
      .map((r) => ({
        room_code: r.room_code,
        room_name: r.name,
        status:
          r.current_player_id === playerId
            ? 'On the Block Now'
            : Array.isArray(r.unsold_queue) && r.unsold_queue.includes(playerId)
              ? 'Unsold — Eligible for Re-Auction'
              : 'Queued for Upcoming Lot',
      }));

    return NextResponse.json({
      player,
      internalAuctionStats: {
        salesCount: visibleSales.length,
        avgAuctionPrice,
        minPrice: prices.length ? Math.min(...prices) : null,
        maxPrice: prices.length ? Math.max(...prices) : null,
        note: 'Derived strictly from verified Football Universe auction records (distinct from external market valuations).',
      },
      recentSales: visibleSales.slice(0, 10),
      availability: liveAvailability.slice(0, 6),
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Market intelligence failed' }, { status: 500 });
  }
}

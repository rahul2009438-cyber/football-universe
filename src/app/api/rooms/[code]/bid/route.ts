import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const BidSchema = z.object({
  player_id: z.string().min(1),
  amount: z.number().int().min(1).max(10000),
});

export async function POST(req: NextRequest, context: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await context.params;
    const roomCode = code.toUpperCase();
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Sign in required to place bids' }, { status: 401 });
    }
    const rl = checkRateLimit(`bid:${user.id}:${roomCode}`, 45, 15_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, 'Bidding too rapidly — wait a second.');

    const body = await req.json();
    const parsed = BidSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid bid payload' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: room } = await admin.from('auction_rooms').select('id').eq('room_code', roomCode).maybeSingle();
    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

    const { data: participant } = await admin
      .from('room_participants')
      .select('id')
      .eq('room_id', room.id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!participant) {
      return NextResponse.json({ error: 'You must join a slot in this room before bidding' }, { status: 403 });
    }

    const { data: rpcRes, error: rpcErr } = await admin.rpc('place_auction_bid', {
      p_room_id: room.id,
      p_participant_id: participant.id,
      p_player_id: parsed.data.player_id,
      p_amount: parsed.data.amount,
      p_is_auto: false,
    });

    if (rpcErr) {
      return NextResponse.json({ error: rpcErr.message }, { status: 500 });
    }

    if (!rpcRes?.ok) {
      return NextResponse.json({ error: rpcRes?.error ?? 'Bid rejected' }, { status: 409 });
    }

    return NextResponse.json(rpcRes);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Bid failed' }, { status: 500 });
  }
}

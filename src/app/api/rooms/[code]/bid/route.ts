import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const BidSchema = z.object({
  player_id: z.string().min(1),
  amount: z.number().int().min(1).max(10000),
});

async function recordFairnessFlag(
  admin: ReturnType<typeof createAdminClient>,
  roomId: string,
  existingFlags: unknown,
  reason: string,
  userId: string,
) {
  try {
    const arr = Array.isArray(existingFlags) ? [...existingFlags] : [];
    arr.push({ user_id: userId, reason, at: new Date().toISOString() });
    await admin
      .from('auction_rooms')
      .update({ fairness_flags: arr.slice(-25) })
      .eq('id', roomId);
  } catch {
  }
}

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

    const admin = createAdminClient();
    const { data: room } = await admin
      .from('auction_rooms')
      .select('id, fairness_flags')
      .eq('room_code', roomCode)
      .maybeSingle();
    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

    const rl = checkRateLimit(`bid:${user.id}:${roomCode}`, 35, 15_000);
    if (!rl.allowed) {
      await recordFairnessFlag(admin, room.id, room.fairness_flags, 'Rapid-fire bid burst throttled', user.id);
      return rateLimitResponse(rl.retryAfterSec, 'Bidding too rapidly — wait a second.');
    }

    const body = await req.json();
    const parsed = BidSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid bid payload' }, { status: 400 });
    }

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
      if (String(rpcRes?.error ?? '').includes('budget')) {
        await recordFairnessFlag(admin, room.id, room.fairness_flags, `Blocked over-budget bid attempt (€${parsed.data.amount}M)`, user.id);
      }
      return NextResponse.json({ error: rpcRes?.error ?? 'Bid rejected', status: 'BID_REJECTED' }, { status: 409 });
    }

    return NextResponse.json({ ...rpcRes, status: 'BID_ACCEPTED' });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Bid failed' }, { status: 500 });
  }
}
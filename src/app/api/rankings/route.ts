import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const roomCode = (searchParams.get('room') ?? '').trim().toUpperCase();
    const admin = createAdminClient();

    const { data: completedRooms } = await admin
      .from('auction_rooms')
      .select('id, room_code, name, status, created_at')
      .order('created_at', { ascending: false })
      .limit(20);

    const targetRoom = roomCode
      ? (completedRooms ?? []).find((r) => r.room_code === roomCode)
      : (completedRooms ?? []).find((r) => r.status === 'completed') ?? (completedRooms ?? [])[0];

    if (!targetRoom) {
      return NextResponse.json({ rooms: completedRooms ?? [], activeRoom: null, rankings: [], participants: [] });
    }

    const [{ data: rankings }, { data: participants }] = await Promise.all([
      admin.from('rankings').select('*').eq('room_id', targetRoom.id).order('overall_rank', { ascending: true }),
      admin.from('room_participants').select('*').eq('room_id', targetRoom.id).order('slot_number', { ascending: true }),
    ]);

    const safeParticipants = (participants ?? []).map((p) => ({
      ...p,
      auto_bid_max: null,
    }));

    return NextResponse.json({
      rooms: completedRooms ?? [],
      activeRoom: targetRoom,
      rankings: rankings ?? [],
      participants: safeParticipants,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Rankings fetch failed' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const ChatSchema = z.object({
  content: z.string().min(1).max(300),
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
      return NextResponse.json({ error: 'Sign in required to send messages' }, { status: 401 });
    }
    const rl = checkRateLimit(`chat:${user.id}:${roomCode}`, 25, 30_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, 'Chat rate limit reached — pause briefly.');

    const body = await req.json();
    const parsed = ChatSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Message cannot be empty' }, { status: 400 });

    const admin = createAdminClient();
    const { data: room } = await admin.from('auction_rooms').select('id').eq('room_code', roomCode).maybeSingle();
    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

    const { data: participant } = await admin
      .from('room_participants')
      .select('id, manager_name, club_name')
      .eq('room_id', room.id)
      .eq('user_id', user.id)
      .maybeSingle();

    const senderName = participant ? `${participant.manager_name} (${participant.club_name})` : user.email?.split('@')[0] ?? 'Spectator';

    const { data: msg, error } = await admin
      .from('room_messages')
      .insert({
        room_id: room.id,
        participant_id: participant?.id ?? null,
        sender_name: senderName,
        message_type: 'chat',
        content: parsed.data.content.trim(),
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ message: msg });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Chat failed' }, { status: 500 });
  }
}

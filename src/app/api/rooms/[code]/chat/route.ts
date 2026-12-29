import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const ChatSchema = z.object({
  content: z.string().min(1).max(300),
});

const ReactionSchema = z.object({
  message_id: z.string().uuid(),
  emoji: z.enum(['🔥', '👏', '⚡', '💎', '😂', '🛡️']),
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
    const { data: room } = await admin
      .from('auction_rooms')
      .select('id, muted_participant_ids')
      .eq('room_code', roomCode)
      .maybeSingle();
    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

    const { data: participant } = await admin
      .from('room_participants')
      .select('id, manager_name, club_name')
      .eq('room_id', room.id)
      .eq('user_id', user.id)
      .maybeSingle();

    const mutedIds: string[] = Array.isArray(room.muted_participant_ids) ? room.muted_participant_ids : [];
    if (participant && mutedIds.includes(participant.id)) {
      return NextResponse.json({ error: 'You have been muted in chat by the room host.' }, { status: 403 });
    }

    const senderName = participant ? `${participant.manager_name} (${participant.club_name})` : user.email?.split('@')[0] ?? 'Spectator';

    const { data: msg, error } = await admin
      .from('room_messages')
      .insert({
        room_id: room.id,
        participant_id: participant?.id ?? null,
        sender_name: senderName,
        message_type: 'chat',
        content: parsed.data.content.trim(),
        reactions: {},
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ message: msg });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Chat failed' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, context: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await context.params;
    const roomCode = code.toUpperCase();
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });

    const body = await req.json();
    const parsed = ReactionSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid reaction' }, { status: 400 });

    const admin = createAdminClient();
    const { data: room } = await admin.from('auction_rooms').select('id').eq('room_code', roomCode).maybeSingle();
    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

    const { data: msg } = await admin
      .from('room_messages')
      .select('id, reactions')
      .eq('id', parsed.data.message_id)
      .eq('room_id', room.id)
      .maybeSingle();
    if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });

    const current = (msg.reactions ?? {}) as Record<string, string[]>;
    const existingList = Array.isArray(current[parsed.data.emoji]) ? current[parsed.data.emoji] : [];
    const hasReacted = existingList.includes(user.id);
    const nextList = hasReacted ? existingList.filter((id) => id !== user.id) : [...existingList, user.id];
    const nextReactions = { ...current, [parsed.data.emoji]: nextList };
    if (nextList.length === 0) delete nextReactions[parsed.data.emoji];

    const { data: updated, error } = await admin
      .from('room_messages')
      .update({ reactions: nextReactions })
      .eq('id', msg.id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, message: updated });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Reaction failed' }, { status: 500 });
  }
}

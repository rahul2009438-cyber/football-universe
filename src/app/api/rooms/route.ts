import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AI_PERSONALITIES, DEFAULT_ROOM_CONFIG } from '@/lib/constants';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const CreateRoomSchema = z.object({
  name: z.string().min(3).max(60),
  visibility: z.enum(['public', 'private']).default('public'),
  club_id: z.string().min(1),
  config: z
    .object({
      starting_budget: z.number().int().min(150).max(3000).default(DEFAULT_ROOM_CONFIG.starting_budget),
      squad_size: z.number().int().min(11).max(25).default(DEFAULT_ROOM_CONFIG.squad_size),
      starting_bid: z.number().int().min(1).max(50).default(DEFAULT_ROOM_CONFIG.starting_bid),
      bid_increment: z.number().int().min(1).max(25).default(DEFAULT_ROOM_CONFIG.bid_increment),
      countdown_seconds: z.number().int().min(10).max(60).default(DEFAULT_ROOM_CONFIG.countdown_seconds),
      min_gk: z.number().int().min(1).max(3).default(1),
      min_def: z.number().int().min(3).max(6).default(4),
      min_mid: z.number().int().min(2).max(6).default(3),
      min_fwd: z.number().int().min(1).max(5).default(3),
      allowed_leagues: z.array(z.string()).default([]),
      allowed_categories: z
        .array(z.enum(['Gold Elite', 'Legendary', 'Icon', 'Blue All-Star', 'Common', 'Special Edition']))
        .default([]),
      player_pool_size: z.number().int().min(15).max(90).default(DEFAULT_ROOM_CONFIG.player_pool_size),
    })
    .optional(),
});

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const admin = createAdminClient();
    const { data: rooms, error } = await admin
      .from('auction_rooms')
      .select('id, room_code, name, host_user_id, visibility, status, config, current_queue_index, player_queue, created_at')
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const roomIds = (rooms ?? []).map((r) => r.id);
    const { data: parts } = roomIds.length
      ? await admin.from('room_participants').select('room_id, user_id, is_ai, club_name').in('room_id', roomIds)
      : { data: [] };

    const visibleRooms = (rooms ?? []).filter((r) => {
      if (r.visibility === 'public') return true;
      if (!user) return false;
      if (r.host_user_id === user.id) return true;
      return (parts ?? []).some((p) => p.room_id === r.id && p.user_id === user.id);
    });

    const enriched = visibleRooms.map((r) => {
      const rParts = (parts ?? []).filter((p) => p.room_id === r.id);
      const humanCount = rParts.filter((p) => !p.is_ai).length;
      return {
        ...r,
        human_count: humanCount,
        ai_count: Math.max(0, 10 - humanCount),
        total_slots: rParts.length || 10,
      };
    });

    return NextResponse.json({ rooms: enriched });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to list rooms' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Please sign in before creating an auction room' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = CreateRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid room configuration', details: parsed.error.flatten() }, { status: 400 });
    }

    const admin = createAdminClient();
    const [{ data: profile }, { data: identity }, { data: allClubs }] = await Promise.all([
      admin.from('profiles').select('display_name, username').eq('id', user.id).maybeSingle(),
      admin.from('club_identities').select('*').eq('user_id', user.id).maybeSingle(),
      admin.from('clubs').select('*'),
    ]);

    const clubsList = allClubs ?? [];
    const hostClub = clubsList.find((c) => c.id === parsed.data.club_id) ?? clubsList[0];
    if (!hostClub) {
      return NextResponse.json({ error: 'Clubs database not seeded yet' }, { status: 500 });
    }

    const cfg = { ...DEFAULT_ROOM_CONFIG, ...(parsed.data.config ?? {}) };
    const roomCode = generateRoomCode();

    const { data: room, error: roomErr } = await admin
      .from('auction_rooms')
      .insert({
        room_code: roomCode,
        name: parsed.data.name,
        host_user_id: user.id,
        visibility: parsed.data.visibility,
        status: 'lobby',
        config: cfg,
      })
      .select()
      .single();

    if (roomErr || !room) {
      return NextResponse.json({ error: roomErr?.message ?? 'Could not create room' }, { status: 500 });
    }

    const hostName = profile?.display_name ?? profile?.username ?? user.email?.split('@')[0] ?? 'Host Manager';
    const hostClubName = identity?.base_club_id === hostClub.id && identity?.custom_name ? identity.custom_name : hostClub.name;
    const hostColors =
      identity?.base_club_id === hostClub.id
        ? { primary: identity.primary_color, secondary: identity.secondary_color, accent: identity.accent_color }
        : { primary: hostClub.primary_color, secondary: hostClub.secondary_color, accent: hostClub.accent_color };

    const remainingClubs = clubsList.filter((c) => c.id !== hostClub.id);
    const participants: {
      room_id: string;
      slot_number: number;
      is_ai: boolean;
      user_id: string | null;
      manager_name: string;
      ai_personality: string | null;
      club_id: string;
      club_name: string;
      club_colors: { primary: string; secondary: string; accent: string };
      budget_starting: number;
      budget_remaining: number;
      is_ready: boolean;
    }[] = [
      {
        room_id: room.id,
        slot_number: 1,
        is_ai: false,
        user_id: user.id,
        manager_name: hostName,
        ai_personality: null,
        club_id: hostClub.id,
        club_name: hostClubName,
        club_colors: hostColors,
        budget_starting: cfg.starting_budget,
        budget_remaining: cfg.starting_budget,
        is_ready: true,
      },
    ];

    for (let slot = 2; slot <= 10; slot++) {
      const aiClub = remainingClubs[(slot - 2) % remainingClubs.length] ?? hostClub;
      const personality = AI_PERSONALITIES[(slot - 2) % AI_PERSONALITIES.length];
      participants.push({
        room_id: room.id,
        slot_number: slot,
        is_ai: true,
        user_id: null,
        manager_name: `AI · ${personality.name.split(' ')[0]} #${slot}`,
        ai_personality: personality.name,
        club_id: aiClub.id,
        club_name: aiClub.name,
        club_colors: {
          primary: aiClub.primary_color,
          secondary: aiClub.secondary_color,
          accent: aiClub.accent_color,
        },
        budget_starting: cfg.starting_budget,
        budget_remaining: cfg.starting_budget,
        is_ready: true,
      });
    }

    const { error: partErr } = await admin.from('room_participants').insert(participants);
    if (partErr) {
      return NextResponse.json({ error: partErr.message }, { status: 500 });
    }

    await admin.from('room_messages').insert({
      room_id: room.id,
      sender_name: 'Auctioneer',
      message_type: 'system',
      content: `Room ${roomCode} opened with 10 club slots (1 Human + 9 AI Strategists). Invite friends or launch auction!`,
    });

    return NextResponse.json({ room });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Room creation failed' }, { status: 500 });
  }
}
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AI_PERSONALITIES, DEFAULT_ROOM_CONFIG, recommendRoomBudget } from '@/lib/constants';
import { buildAuctionPlayerPool } from '@/lib/pool-engine';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { AIPersonality, Player, RoomConfig } from '@/types/football';

const CreateRoomSchema = z.object({
  name: z.string().min(3).max(60),
  visibility: z.enum(['public', 'private']).default('public'),
  mode: z.enum(['ai', 'friends', 'matchmaking']).default('ai'),
  ai_difficulty: z.enum(['casual', 'standard', 'expert']).default('standard'),
  club_id: z.string().min(1),
  event_id: z.string().uuid().optional().nullable(),
  region: z.string().max(40).default('Global'),
  language: z.enum(['en', 'bn', 'hi', 'es', 'fr', 'pt']).default('en'),
  is_featured: z.boolean().default(false),
  scheduled_at: z.string().optional().nullable(),
  config: z
    .object({
      starting_budget: z.number().int().min(150).max(5000).default(DEFAULT_ROOM_CONFIG.starting_budget),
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
      player_pool_size: z.number().int().min(15).max(120).default(DEFAULT_ROOM_CONFIG.player_pool_size),
      legendary_enabled: z.boolean().default(true),
      active_enabled: z.boolean().default(true),
      pool_mode: z.enum(['legends_only', 'present_stars', 'mixed_universe', 'classic_random', 'custom']).optional(),
      pool_mix: z
        .object({
          legends_pct: z.number().int().min(0).max(100),
          active_pct: z.number().int().min(0).max(100),
        })
        .optional(),
      round_mode: z.enum(['mixed', 'positional_rounds']).optional(),
      custom_pool: z
        .object({
          positions: z.array(z.enum(['GK', 'DEF', 'MID', 'FWD'])).optional(),
          talent_tier: z.enum(['all', 'young', 'experienced']).optional(),
          include_legends: z.boolean().optional(),
          include_active: z.boolean().optional(),
          nationalities: z.array(z.string()).optional(),
          league_ids: z.array(z.string()).optional(),
          club_ids: z.array(z.string()).optional(),
          era_filter: z.enum(['all', 'classic-icon', 'modern-legend', 'active']).optional(),
        })
        .optional(),
      budget_mode: z.enum(['preset', 'custom', 'ai_recommended', 'random']).default('preset'),
      random_budget_min: z.number().int().min(150).max(3000).default(550),
      random_budget_max: z.number().int().min(200).max(4000).default(950),
      participating_clubs: z.array(z.string()).max(10).default([]),
      ai_personalities: z.array(z.string()).max(9).default([]),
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

export async function GET(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { searchParams } = new URL(req.url);
    const region = (searchParams.get('region') ?? '').trim();
    const language = (searchParams.get('language') ?? '').trim();
    const statusFilter = (searchParams.get('status') ?? '').trim();

    const admin = createAdminClient();
    let query = admin
      .from('auction_rooms')
      .select('id, room_code, name, host_user_id, visibility, mode, ai_difficulty, status, config, current_queue_index, player_queue, region, language, is_featured, scheduled_at, completed_at, created_at')
      .order('created_at', { ascending: false })
      .limit(50);

    if (region && region !== 'All' && region !== 'Global') {
      query = query.eq('region', region);
    }
    if (language && language !== 'all') {
      query = query.eq('language', language);
    }
    if (statusFilter && statusFilter !== 'all') {
      query = query.eq('status', statusFilter);
    }

    const { data: rooms, error } = await query;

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
    const rl = checkRateLimit(`create_room:${user.id}`, 15, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = CreateRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid room configuration', details: parsed.error.flatten() }, { status: 400 });
    }

    const admin = createAdminClient();
    const [{ data: profile }, { data: identity }, { data: allClubs }, { data: allPlayers }] = await Promise.all([
      admin.from('profiles').select('display_name, username').eq('id', user.id).maybeSingle(),
      admin.from('club_identities').select('*').eq('user_id', user.id).maybeSingle(),
      admin.from('clubs').select('*'),
      admin.from('players').select('*').range(0, 999),
    ]);

    const clubsList = allClubs ?? [];
    const hostClub = clubsList.find((c) => c.id === parsed.data.club_id) ?? clubsList[0];
    if (!hostClub) {
      return NextResponse.json({ error: 'Clubs database not seeded yet' }, { status: 500 });
    }

    const rawCfg = { ...DEFAULT_ROOM_CONFIG, ...(parsed.data.config ?? {}) };
    if (rawCfg.pool_mode === 'legends_only') {
      rawCfg.legendary_enabled = true;
      rawCfg.active_enabled = false;
    } else if (rawCfg.pool_mode === 'present_stars') {
      rawCfg.legendary_enabled = false;
      rawCfg.active_enabled = true;
    } else if (rawCfg.pool_mode === 'mixed_universe') {
      rawCfg.legendary_enabled = true;
      rawCfg.active_enabled = true;
    }
    if (rawCfg.budget_mode === 'ai_recommended') {
      const rec = recommendRoomBudget({
        squadSize: rawCfg.squad_size,
        poolSize: rawCfg.player_pool_size,
        countdownSeconds: rawCfg.countdown_seconds,
      });
      rawCfg.starting_budget = rec.recommended;
    }

    const cfg = rawCfg;
    const roomCode = generateRoomCode();
    const visibility = parsed.data.mode === 'friends' ? 'private' : parsed.data.visibility;

    const initialPool = buildAuctionPlayerPool((allPlayers ?? []) as Player[], cfg as Partial<RoomConfig>);

    const { data: room, error: roomErr } = await admin
      .from('auction_rooms')
      .insert({
        room_code: roomCode,
        name: parsed.data.name,
        host_user_id: user.id,
        visibility,
        mode: parsed.data.mode,
        ai_difficulty: parsed.data.ai_difficulty,
        lot_starting_bid: cfg.starting_bid,
        status: 'lobby',
        config: cfg,
        player_queue: initialPool.queueIds,
        event_id: parsed.data.event_id ?? null,
        region: parsed.data.region ?? 'Global',
        language: parsed.data.language ?? 'en',
        is_featured: parsed.data.is_featured ?? false,
        scheduled_at: parsed.data.scheduled_at ?? null,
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

    // Resolve the remaining 9 clubs (respect host's participating_clubs choice if supplied)
    const customClubPool = (cfg.participating_clubs ?? [])
      .map((id) => clubsList.find((c) => c.id === id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c && c.id !== hostClub.id));
    const fallbackPool = clubsList.filter((c) => c.id !== hostClub.id && !customClubPool.some((x) => x.id === c.id));
    const orderedOthers = [...customClubPool, ...fallbackPool];

    function slotBudget(): number {
      if (cfg.budget_mode !== 'random') return cfg.starting_budget;
      const min = Math.min(cfg.random_budget_min ?? 550, cfg.random_budget_max ?? 950);
      const max = Math.max(cfg.random_budget_min ?? 550, cfg.random_budget_max ?? 950);
      const rand = min + Math.random() * (max - min);
      return Math.round(rand / 5) * 5;
    }

    const hostBudget = slotBudget();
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
        budget_starting: hostBudget,
        budget_remaining: hostBudget,
        is_ready: true,
      },
    ];

    const allowedPers = (cfg.ai_personalities ?? []).filter((name): name is AIPersonality =>
      AI_PERSONALITIES.some((p) => p.name === name),
    );
    const persPool = allowedPers.length > 0 ? allowedPers : AI_PERSONALITIES.map((p) => p.name);

    for (let slot = 2; slot <= 10; slot++) {
      const aiClub = orderedOthers[(slot - 2) % orderedOthers.length] ?? hostClub;
      const personalityName = persPool[(slot - 2) % persPool.length];
      const b = slotBudget();
      participants.push({
        room_id: room.id,
        slot_number: slot,
        is_ai: true,
        user_id: null,
        manager_name: `AI · ${personalityName.split(' ')[0]} #${slot}`,
        ai_personality: personalityName,
        club_id: aiClub.id,
        club_name: aiClub.name,
        club_colors: {
          primary: aiClub.primary_color,
          secondary: aiClub.secondary_color,
          accent: aiClub.accent_color,
        },
        budget_starting: b,
        budget_remaining: b,
        is_ready: true,
      });
    }

    const { error: partErr } = await admin.from('room_participants').insert(participants);
    if (partErr) {
      return NextResponse.json({ error: partErr.message }, { status: 500 });
    }

    const budgetNote =
      cfg.budget_mode === 'random'
        ? `Random budget rule active (€${cfg.random_budget_min}M–€${cfg.random_budget_max}M).`
        : `Uniform budget €${cfg.starting_budget}M (${cfg.budget_mode}).`;

    await admin.from('room_messages').insert({
      room_id: room.id,
      sender_name: 'Auctioneer',
      message_type: 'system',
      content: `Room ${roomCode} [${parsed.data.mode.toUpperCase()} · ${parsed.data.ai_difficulty} AI] ready with 10 clubs. ${budgetNote}`,
    });

    return NextResponse.json({ room });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Room creation failed' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { AI_PERSONALITIES, DEFAULT_ROOM_CONFIG } from '@/lib/constants';
import { buildAuctionPlayerPool } from '@/lib/pool-engine';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { Player, PoolMode, PoolRoundMode } from '@/types/football';

function genCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Sign in required for Random Online Matchmaking' }, { status: 401 });
    }
    const rl = checkRateLimit(`matchmake:${user.id}`, 20, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json().catch(() => ({}));
    const preferredClubId = typeof body.club_id === 'string' ? body.club_id : undefined;
    const requestedPoolMode: PoolMode =
      body.pool_mode === 'legends_only' ||
      body.pool_mode === 'present_stars' ||
      body.pool_mode === 'mixed_universe' ||
      body.pool_mode === 'classic_random'
        ? body.pool_mode
        : 'classic_random';
    const requestedRoundMode: PoolRoundMode = body.round_mode === 'positional_rounds' ? 'positional_rounds' : 'mixed';
    const legendsPct =
      body.pool_mix && typeof body.pool_mix.legends_pct === 'number'
        ? Math.max(0, Math.min(100, Math.round(body.pool_mix.legends_pct)))
        : 50;
    const requestedMix = { legends_pct: legendsPct, active_pct: 100 - legendsPct };

    const admin = createAdminClient();
    const [{ data: profile }, { data: clubs }, { data: allPlayers }] = await Promise.all([
      admin.from('profiles').select('display_name, username').eq('id', user.id).maybeSingle(),
      admin.from('clubs').select('*'),
      admin.from('players').select('*').range(0, 999),
    ]);

    const managerName = profile?.display_name ?? profile?.username ?? user.email?.split('@')[0] ?? 'Online Manager';

    // 1. Reconnect if already participating in an active/lobby matchmaking room
    const { data: mySlots } = await admin
      .from('room_participants')
      .select('room_id')
      .eq('user_id', user.id);

    if (mySlots && mySlots.length > 0) {
      const roomIds = mySlots.map((s) => s.room_id);
      const { data: existingMatchRoom } = await admin
        .from('auction_rooms')
        .select('room_code, status, mode')
        .in('id', roomIds)
        .eq('mode', 'matchmaking')
        .in('status', ['lobby', 'live'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingMatchRoom) {
        return NextResponse.json({
          ok: true,
          status: 'reconnected',
          room_code: existingMatchRoom.room_code,
          message: `Reconnected to your active matchmaking room ${existingMatchRoom.room_code}.`,
        });
      }
    }

    // 2. Find an open public matchmaking lobby with matching pool mode and >=1 AI slot
    const { data: openLobbies } = await admin
      .from('auction_rooms')
      .select('id, room_code, name, config')
      .eq('mode', 'matchmaking')
      .eq('visibility', 'public')
      .eq('status', 'lobby')
      .order('created_at', { ascending: false })
      .limit(15);

    const matchingLobbies = (openLobbies ?? []).filter((l) => {
      if (!body.pool_mode) return true;
      const lobbyMode = (l.config as Record<string, unknown> | null)?.pool_mode ?? 'classic_random';
      return lobbyMode === requestedPoolMode;
    });

    for (const lobby of matchingLobbies) {
      const { data: parts } = await admin
        .from('room_participants')
        .select('*')
        .eq('room_id', lobby.id)
        .order('slot_number', { ascending: true });

      const aiSlot = [...(parts ?? [])].reverse().find((p) => p.is_ai);
      if (!aiSlot) continue;

      const takenClubs = new Set((parts ?? []).filter((p) => p.id !== aiSlot.id).map((p) => p.club_id));
      const chosenClub =
        (preferredClubId ? (clubs ?? []).find((c) => c.id === preferredClubId && !takenClubs.has(c.id)) : null) ??
        (clubs ?? []).find((c) => c.id === aiSlot.club_id) ??
        (clubs ?? [])[0];

      const { data: claimed, error: claimErr } = await admin
        .from('room_participants')
        .update({
          is_ai: false,
          user_id: user.id,
          manager_name: managerName,
          ai_personality: null,
          club_id: chosenClub?.id ?? aiSlot.club_id,
          club_name: chosenClub?.name ?? aiSlot.club_name,
          club_colors: chosenClub
            ? { primary: chosenClub.primary_color, secondary: chosenClub.secondary_color, accent: chosenClub.accent_color }
            : aiSlot.club_colors,
          last_seen_at: new Date().toISOString(),
        })
        .eq('id', aiSlot.id)
        .eq('is_ai', true)
        .select()
        .single();

      if (!claimErr && claimed) {
        await admin.from('room_messages').insert({
          room_id: lobby.id,
          participant_id: claimed.id,
          sender_name: 'Matchmaker',
          message_type: 'system',
          content: `${managerName} matched online into Slot #${claimed.slot_number} (${claimed.club_name}).`,
        });

        return NextResponse.json({
          ok: true,
          status: 'matched',
          room_code: lobby.room_code,
          message: `Matched with real lobby ${lobby.room_code} (${lobby.name})!`,
        });
      }
    }

    // 3. Otherwise allocate a fresh 10-slot matchmaking arena
    const clubsList = clubs ?? [];
    const hostClub =
      (preferredClubId ? clubsList.find((c) => c.id === preferredClubId) : null) ?? clubsList[0];
    if (!hostClub) {
      return NextResponse.json({ error: 'Clubs dataset not seeded yet' }, { status: 500 });
    }

    const cfg = {
      ...DEFAULT_ROOM_CONFIG,
      budget_mode: 'preset' as const,
      pool_mode: requestedPoolMode,
      pool_mix: requestedMix,
      round_mode: requestedRoundMode,
      legendary_enabled: requestedPoolMode !== 'present_stars',
      active_enabled: requestedPoolMode !== 'legends_only',
    };
    const poolRes = buildAuctionPlayerPool((allPlayers ?? []) as Player[], cfg);
    const code = genCode();
    const { data: newRoom, error: roomErr } = await admin
      .from('auction_rooms')
      .insert({
        room_code: code,
        name: `Global Matchmaking #${code}`,
        host_user_id: user.id,
        visibility: 'public',
        status: 'lobby',
        mode: 'matchmaking',
        ai_difficulty: 'standard',
        lot_starting_bid: cfg.starting_bid,
        config: cfg,
        player_queue: poolRes.queueIds,
      })
      .select()
      .single();

    if (roomErr || !newRoom) {
      return NextResponse.json({ error: roomErr?.message ?? 'Failed to allocate matchmaking room' }, { status: 500 });
    }

    const others = clubsList.filter((c) => c.id !== hostClub.id);
    const participants: Record<string, unknown>[] = [
      {
        room_id: newRoom.id,
        slot_number: 1,
        is_ai: false,
        user_id: user.id,
        manager_name: managerName,
        ai_personality: null,
        club_id: hostClub.id,
        club_name: hostClub.name,
        club_colors: { primary: hostClub.primary_color, secondary: hostClub.secondary_color, accent: hostClub.accent_color },
        budget_starting: cfg.starting_budget,
        budget_remaining: cfg.starting_budget,
        is_ready: true,
      },
    ];

    for (let s = 2; s <= 10; s++) {
      const c = others[(s - 2) % others.length] ?? hostClub;
      const p = AI_PERSONALITIES[(s - 2) % AI_PERSONALITIES.length];
      participants.push({
        room_id: newRoom.id,
        slot_number: s,
        is_ai: true,
        user_id: null,
        manager_name: `AI · ${p.name.split(' ')[0]} #${s}`,
        ai_personality: p.name,
        club_id: c.id,
        club_name: c.name,
        club_colors: { primary: c.primary_color, secondary: c.secondary_color, accent: c.accent_color },
        budget_starting: cfg.starting_budget,
        budget_remaining: cfg.starting_budget,
        is_ready: true,
      });
    }

    await admin.from('room_participants').insert(participants);
    await admin.from('room_messages').insert({
      room_id: newRoom.id,
      sender_name: 'Matchmaker',
      message_type: 'system',
      content: `Online matchmaking room ${code} created by ${managerName}. Open for other online managers or start anytime with AI Strategists!`,
    });

    return NextResponse.json({
      ok: true,
      status: 'created',
      room_code: code,
      message: `Created new public matchmaking arena ${code}. Other online players can match in automatically.`,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Matchmaking failed' }, { status: 500 });
  }
}

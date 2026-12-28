import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { scalePlayerOpeningBid } from '@/lib/constants';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const RoomActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('join'),
    club_id: z.string().optional(),
  }),
  z.object({
    action: z.literal('select_club'),
    club_id: z.string().min(1),
  }),
  z.object({
    action: z.literal('toggle_ready'),
  }),
  z.object({
    action: z.literal('start'),
  }),
  z.object({
    action: z.literal('rematch'),
  }),
  z.object({
    action: z.literal('set_auto_bid'),
    auto_bid_max: z.number().int().min(0).max(5000).nullable(),
  }),
]);

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export async function GET(_req: NextRequest, context: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await context.params;
    const roomCode = code.toUpperCase();
    const admin = createAdminClient();
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data: room, error: roomErr } = await admin
      .from('auction_rooms')
      .select('*')
      .eq('room_code', roomCode)
      .maybeSingle();

    if (roomErr || !room) {
      return NextResponse.json({ error: 'Auction room not found' }, { status: 404 });
    }

    const [
      { data: participants },
      { data: purchases },
      { data: bids },
      { data: messages },
      { data: rankings },
      { data: currentPlayer },
    ] = await Promise.all([
      admin.from('room_participants').select('*').eq('room_id', room.id).order('slot_number', { ascending: true }),
      admin.from('purchases').select('*, player:players(*)').eq('room_id', room.id).order('purchased_at', { ascending: false }),
      room.current_player_id
        ? admin
            .from('bids')
            .select('*')
            .eq('room_id', room.id)
            .eq('player_id', room.current_player_id)
            .order('created_at', { ascending: false })
            .limit(20)
        : Promise.resolve({ data: [] }),
      admin.from('room_messages').select('*').eq('room_id', room.id).order('created_at', { ascending: false }).limit(60),
      admin.from('rankings').select('*').eq('room_id', room.id).order('overall_rank', { ascending: true }),
      room.current_player_id
        ? admin.from('players').select('*').eq('id', room.current_player_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const safeParticipants = (participants ?? []).map((p) => ({
      ...p,
      auto_bid_max: user && p.user_id === user.id ? p.auto_bid_max : null,
    }));

    const myParticipant = user ? safeParticipants.find((p) => p.user_id === user.id) ?? null : null;

    return NextResponse.json({
      room,
      participants: safeParticipants,
      purchases: purchases ?? [],
      bids: bids ?? [],
      messages: (messages ?? []).reverse(),
      rankings: rankings ?? [],
      currentPlayer: currentPlayer ?? null,
      myParticipant,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to fetch room state' }, { status: 500 });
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
      return NextResponse.json({ error: 'Sign in required for room actions' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = RoomActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid room action', details: parsed.error.flatten() }, { status: 400 });
    }
    const actionData = parsed.data;

    const admin = createAdminClient();
    const { data: room } = await admin.from('auction_rooms').select('*').eq('room_code', roomCode).maybeSingle();
    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

    const { data: participants } = await admin
      .from('room_participants')
      .select('*')
      .eq('room_id', room.id)
      .order('slot_number', { ascending: true });
    const parts = participants ?? [];
    const existing = parts.find((p) => p.user_id === user.id);

    if (actionData.action === 'join') {
      if (existing) {
        await admin
          .from('room_participants')
          .update({ last_seen_at: new Date().toISOString() })
          .eq('id', existing.id);
        return NextResponse.json({ ok: true, participant: existing, reconnected: true });
      }

      const aiSlot = [...parts].reverse().find((p) => p.is_ai);
      if (!aiSlot) {
        return NextResponse.json({ error: 'All 10 manager slots are occupied by human players (Spectator mode active)' }, { status: 409 });
      }

      const [{ data: profile }, { data: clubs }] = await Promise.all([
        admin.from('profiles').select('display_name, username').eq('id', user.id).maybeSingle(),
        admin.from('clubs').select('*'),
      ]);
      const takenClubIds = new Set(parts.filter((p) => p.id !== aiSlot.id).map((p) => p.club_id));
      const requestedClub = actionData.club_id
        ? (clubs ?? []).find((c) => c.id === actionData.club_id && !takenClubIds.has(c.id))
        : null;
      const chosenClub = requestedClub ?? (clubs ?? []).find((c) => c.id === aiSlot.club_id) ?? (clubs ?? [])[0];
      const managerName = profile?.display_name ?? profile?.username ?? user.email?.split('@')[0] ?? 'Human Manager';

      const { data: updated, error: updErr } = await admin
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
          is_ready: true,
          last_seen_at: new Date().toISOString(),
        })
        .eq('id', aiSlot.id)
        .eq('is_ai', true)
        .select()
        .single();

      if (updErr || !updated) {
        return NextResponse.json({ error: 'Slot claimed simultaneously, please retry' }, { status: 409 });
      }

      await admin.from('room_messages').insert({
        room_id: room.id,
        participant_id: updated.id,
        sender_name: 'Auctioneer',
        message_type: 'system',
        content: `${managerName} joined Slot #${updated.slot_number} (${updated.club_name}).`,
      });

      return NextResponse.json({ ok: true, participant: updated });
    }

    if (!existing) {
      return NextResponse.json({ error: 'You are not a participant in this room' }, { status: 403 });
    }

    if (actionData.action === 'toggle_ready') {
      const { data: updated } = await admin
        .from('room_participants')
        .update({ is_ready: !existing.is_ready, last_seen_at: new Date().toISOString() })
        .eq('id', existing.id)
        .select()
        .single();
      return NextResponse.json({ ok: true, participant: updated });
    }

    if (actionData.action === 'select_club') {
      if (room.status !== 'lobby') {
        return NextResponse.json({ error: 'Clubs can only be changed before the auction starts' }, { status: 400 });
      }
      const { data: club } = await admin.from('clubs').select('*').eq('id', actionData.club_id).maybeSingle();
      if (!club) return NextResponse.json({ error: 'Club not found' }, { status: 404 });
      const { data: updated } = await admin
        .from('room_participants')
        .update({
          club_id: club.id,
          club_name: club.name,
          club_colors: { primary: club.primary_color, secondary: club.secondary_color, accent: club.accent_color },
        })
        .eq('id', existing.id)
        .select()
        .single();
      return NextResponse.json({ ok: true, participant: updated });
    }

    if (actionData.action === 'set_auto_bid') {
      const val = actionData.auto_bid_max;
      if (val !== null && val > existing.budget_remaining) {
        return NextResponse.json({ error: 'Auto-bid limit exceeds your remaining budget' }, { status: 400 });
      }
      const { data: updated } = await admin
        .from('room_participants')
        .update({ auto_bid_max: val })
        .eq('id', existing.id)
        .select()
        .single();
      return NextResponse.json({ ok: true, participant: updated });
    }

    if (actionData.action === 'rematch') {
      if (room.status !== 'completed') {
        return NextResponse.json({ error: 'Rematch available after room finishes' }, { status: 400 });
      }
      const newCode = generateRoomCode();
      const { data: newRoom, error: rErr } = await admin
        .from('auction_rooms')
        .insert({
          room_code: newCode,
          name: `${room.name} · Rematch`,
          host_user_id: room.host_user_id ?? user.id,
          visibility: room.visibility,
          mode: room.mode,
          ai_difficulty: room.ai_difficulty,
          lot_starting_bid: room.config?.starting_bid ?? 8,
          status: 'lobby',
          config: room.config,
        })
        .select()
        .single();
      if (rErr || !newRoom) return NextResponse.json({ error: rErr?.message ?? 'Rematch failed' }, { status: 500 });

      const newParts = parts.map((p) => ({
        room_id: newRoom.id,
        slot_number: p.slot_number,
        is_ai: p.is_ai,
        user_id: p.user_id,
        manager_name: p.manager_name,
        ai_personality: p.ai_personality,
        club_id: p.club_id,
        club_name: p.club_name,
        club_colors: p.club_colors,
        budget_starting: p.budget_starting,
        budget_remaining: p.budget_starting,
        is_ready: true,
      }));
      await admin.from('room_participants').insert(newParts);
      await admin.from('room_messages').insert({
        room_id: newRoom.id,
        sender_name: 'Auctioneer',
        message_type: 'system',
        content: `Rematch room ${newCode} opened with all 10 clubs reset and ready!`,
      });
      return NextResponse.json({ ok: true, room_code: newCode });
    }

    if (actionData.action === 'start') {
      if (room.host_user_id !== user.id) {
        return NextResponse.json({ error: 'Only the room host can start the auction' }, { status: 403 });
      }
      if (room.status !== 'lobby') {
        return NextResponse.json({ error: 'Auction already started' }, { status: 400 });
      }

      let pq = admin.from('players').select('id, position, league_id, card_category, base_auction_value, is_retired');
      const allowedLeagues = room.config?.allowed_leagues ?? [];
      const allowedCats = room.config?.allowed_categories ?? [];
      const legendaryOn = room.config?.legendary_enabled ?? true;
      const activeOn = room.config?.active_enabled ?? true;

      if (allowedLeagues.length > 0) pq = pq.in('league_id', allowedLeagues);
      if (allowedCats.length > 0) pq = pq.in('card_category', allowedCats);
      if (legendaryOn && !activeOn) pq = pq.eq('is_retired', true);
      else if (!legendaryOn && activeOn) pq = pq.eq('is_retired', false);

      const { data: candidates } = await pq;
      let pool = candidates ?? [];
      if (pool.length < 15) {
        const { data: fallback } = await admin
          .from('players')
          .select('id, position, league_id, card_category, base_auction_value, is_retired');
        pool = fallback ?? [];
      }

      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      const poolSize = Math.min(shuffled.length, Math.max(15, room.config?.player_pool_size ?? 45));
      const gks = shuffled.filter((p) => p.position === 'GK').slice(0, Math.max(4, Math.floor(poolSize * 0.14)));
      const defs = shuffled.filter((p) => p.position === 'DEF').slice(0, Math.max(6, Math.floor(poolSize * 0.3)));
      const mids = shuffled.filter((p) => p.position === 'MID').slice(0, Math.max(6, Math.floor(poolSize * 0.3)));
      const fwds = shuffled.filter((p) => p.position === 'FWD').slice(0, Math.max(6, Math.floor(poolSize * 0.26)));

      const selectedSet = new Set<string>();
      const queue: string[] = [];
      for (const p of [...gks, ...defs, ...mids, ...fwds, ...shuffled]) {
        if (queue.length >= poolSize) break;
        if (!selectedSet.has(p.id)) {
          selectedSet.add(p.id);
          queue.push(p.id);
        }
      }
      queue.sort(() => Math.random() - 0.5);

      const firstPlayer = pool.find((p) => p.id === queue[0]);
      const firstOpenBid = scalePlayerOpeningBid(
        firstPlayer?.base_auction_value ?? 20,
        Number(room.config?.starting_budget ?? 750),
        Number(room.config?.starting_bid ?? 8),
      );

      const countdown = Number(room.config?.countdown_seconds ?? 22);
      const now = new Date();
      const endsAt = new Date(now.getTime() + countdown * 1000);

      const { data: updatedRoom, error: startErr } = await admin
        .from('auction_rooms')
        .update({
          status: 'live',
          player_queue: queue,
          current_queue_index: 0,
          current_player_id: queue[0] ?? null,
          current_bid: 0,
          lot_starting_bid: firstOpenBid,
          highest_bidder_slot_id: null,
          round_started_at: now.toISOString(),
          round_ends_at: endsAt.toISOString(),
          version: room.version + 1,
        })
        .eq('id', room.id)
        .select()
        .single();

      if (startErr) return NextResponse.json({ error: startErr.message }, { status: 500 });

      await admin.from('room_messages').insert({
        room_id: room.id,
        sender_name: 'Auctioneer',
        message_type: 'system',
        content: `Auction is LIVE! ${queue.length} verified players in the pool across 10 clubs.`,
      });

      return NextResponse.json({ ok: true, room: updatedRoom });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Room action failed' }, { status: 500 });
  }
}

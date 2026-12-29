import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { scalePlayerOpeningBid } from '@/lib/constants';
import { buildAuctionPlayerPool } from '@/lib/pool-engine';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { Player } from '@/types/football';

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
    action: z.literal('pause'),
  }),
  z.object({
    action: z.literal('resume'),
  }),
  z.object({
    action: z.literal('update_queue'),
    player_queue: z.array(z.string().min(1)).min(5).max(120),
  }),
  z.object({
    action: z.literal('toggle_featured'),
    player_id: z.string().min(1),
  }),
  z.object({
    action: z.literal('mute_participant'),
    participant_id: z.string().uuid(),
  }),
  z.object({
    action: z.literal('rematch'),
  }),
  z.object({
    action: z.literal('reauction'),
    player_ids: z.array(z.string().min(1)).min(1).max(30),
  }),
  z.object({
    action: z.literal('update_settings'),
    visibility: z.enum(['public', 'private']).optional(),
    countdown_seconds: z.number().int().min(10).max(60).optional(),
    bid_increment: z.number().int().min(1).max(25).optional(),
    pool_mode: z.enum(['legends_only', 'present_stars', 'mixed_universe', 'classic_random', 'custom']).optional(),
    round_mode: z.enum(['mixed', 'positional_rounds']).optional(),
    legends_pct: z.number().int().min(0).max(100).optional(),
    player_pool_size: z.number().int().min(15).max(120).optional(),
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

    const unsoldIds: string[] = Array.isArray(room.unsold_queue) ? room.unsold_queue : [];
    const queueIds: string[] = Array.isArray(room.player_queue) ? room.player_queue : [];
    const previewIds =
      room.status === 'lobby'
        ? queueIds.slice(0, 120)
        : queueIds.slice(room.current_queue_index ?? 0, (room.current_queue_index ?? 0) + 25);

    const [
      { data: participants },
      { data: purchases },
      { data: bids },
      { data: allRoomBids },
      { data: messages },
      { data: rankings },
      { data: currentPlayer },
      { data: unsoldPlayers },
      { data: queuePlayersRaw },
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
            .limit(30)
        : Promise.resolve({ data: [] }),
      admin.from('bids').select('*').eq('room_id', room.id).order('created_at', { ascending: false }).limit(200),
      admin.from('room_messages').select('*').eq('room_id', room.id).order('created_at', { ascending: false }).limit(100),
      admin.from('rankings').select('*').eq('room_id', room.id).order('overall_rank', { ascending: true }),
      room.current_player_id
        ? admin.from('players').select('*').eq('id', room.current_player_id).maybeSingle()
        : Promise.resolve({ data: null }),
      unsoldIds.length > 0 ? admin.from('players').select('*').in('id', unsoldIds) : Promise.resolve({ data: [] }),
      previewIds.length > 0 ? admin.from('players').select('*').in('id', previewIds) : Promise.resolve({ data: [] }),
    ]);

    const queueMap = new Map((queuePlayersRaw ?? []).map((p) => [p.id, p]));
    const queuePreviewPlayers = previewIds.map((id) => queueMap.get(id)).filter(Boolean);

    const safeParticipants = (participants ?? []).map((p) => ({
      ...p,
      auto_bid_max: user && p.user_id === user.id ? p.auto_bid_max : null,
    }));

    const myParticipant = user ? safeParticipants.find((p) => p.user_id === user.id) ?? null : null;

    return NextResponse.json({
      server_now: new Date().toISOString(),
      room,
      participants: safeParticipants,
      purchases: purchases ?? [],
      bids: bids ?? [],
      allBids: allRoomBids ?? [],
      messages: (messages ?? []).reverse(),
      rankings: rankings ?? [],
      currentPlayer: currentPlayer ?? null,
      unsoldPlayers: unsoldIds.length > 0 ? unsoldPlayers ?? [] : [],
      queuePreviewPlayers,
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
        admin.from('clubs').select('*').range(0, 1499),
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
      if (room.status !== 'lobby') {
        return NextResponse.json({ error: 'Ready status can only be toggled in the lobby' }, { status: 400 });
      }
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
      const clubInUse = parts.some((p) => p.id !== existing.id && p.club_id === actionData.club_id);
      if (clubInUse) {
        return NextResponse.json({ error: 'That club is already claimed by another manager in this room' }, { status: 409 });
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

    if (actionData.action === 'update_settings') {
      if (room.host_user_id !== user.id) {
        return NextResponse.json({ error: 'Only the host can modify room settings' }, { status: 403 });
      }
      if (room.status !== 'lobby') {
        return NextResponse.json({ error: 'Room rules are locked once the auction starts' }, { status: 400 });
      }
      const nextCfg = {
        ...(room.config ?? {}),
        ...(actionData.countdown_seconds !== undefined ? { countdown_seconds: actionData.countdown_seconds } : {}),
        ...(actionData.bid_increment !== undefined ? { bid_increment: actionData.bid_increment } : {}),
        ...(actionData.pool_mode !== undefined ? { pool_mode: actionData.pool_mode } : {}),
        ...(actionData.round_mode !== undefined ? { round_mode: actionData.round_mode } : {}),
        ...(actionData.player_pool_size !== undefined ? { player_pool_size: actionData.player_pool_size } : {}),
        ...(actionData.legends_pct !== undefined
          ? { pool_mix: { legends_pct: actionData.legends_pct, active_pct: 100 - actionData.legends_pct } }
          : {}),
      };
      const poolChanged =
        actionData.pool_mode !== undefined ||
        actionData.round_mode !== undefined ||
        actionData.legends_pct !== undefined ||
        actionData.player_pool_size !== undefined;

      let nextQueue = room.player_queue;
      if (poolChanged) {
        const { data: allPlayers } = await admin.from('players').select('*').range(0, 999);
        nextQueue = buildAuctionPlayerPool((allPlayers ?? []) as Player[], nextCfg).queueIds;
      }

      const { data: updated, error: uErr } = await admin
        .from('auction_rooms')
        .update({
          visibility: actionData.visibility ?? room.visibility,
          config: nextCfg,
          player_queue: nextQueue,
          version: room.version + 1,
        })
        .eq('id', room.id)
        .select()
        .single();
      if (uErr) return NextResponse.json({ error: uErr.message }, { status: 500 });
      return NextResponse.json({ ok: true, room: updated });
    }

    if (actionData.action === 'pause') {
      if (room.host_user_id !== user.id) {
        return NextResponse.json({ error: 'Only the room host can pause the auction' }, { status: 403 });
      }
      if (room.status !== 'live') {
        return NextResponse.json({ error: 'Only live auctions can be paused' }, { status: 400 });
      }
      const remSec = room.round_ends_at
        ? Math.max(2, Math.ceil((new Date(room.round_ends_at).getTime() - Date.now()) / 1000))
        : Number(room.config?.countdown_seconds ?? 22);
      const { data: pausedRoom, error: pErr } = await admin
        .from('auction_rooms')
        .update({
          status: 'paused',
          paused_remaining_seconds: remSec,
          round_ends_at: null,
          version: room.version + 1,
        })
        .eq('id', room.id)
        .select()
        .single();
      if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });
      await admin.from('room_messages').insert({
        room_id: room.id,
        sender_name: 'Auctioneer',
        message_type: 'system',
        content: `Auction PAUSED by host with ${remSec}s preserved on the clock.`,
      });
      return NextResponse.json({ ok: true, room: pausedRoom });
    }

    if (actionData.action === 'resume') {
      if (room.host_user_id !== user.id) {
        return NextResponse.json({ error: 'Only the room host can resume the auction' }, { status: 403 });
      }
      if (room.status !== 'paused') {
        return NextResponse.json({ error: 'Auction is not paused' }, { status: 400 });
      }
      const remSec = Math.max(5, Number(room.paused_remaining_seconds ?? room.config?.countdown_seconds ?? 18));
      const newEndsAt = new Date(Date.now() + remSec * 1000).toISOString();
      const { data: resumedRoom, error: rErr } = await admin
        .from('auction_rooms')
        .update({
          status: 'live',
          paused_remaining_seconds: null,
          round_ends_at: newEndsAt,
          version: room.version + 1,
        })
        .eq('id', room.id)
        .select()
        .single();
      if (rErr) return NextResponse.json({ error: rErr.message }, { status: 500 });
      await admin.from('room_messages').insert({
        room_id: room.id,
        sender_name: 'Auctioneer',
        message_type: 'system',
        content: `Auction RESUMED (${remSec}s remaining on the current lot).`,
      });
      return NextResponse.json({ ok: true, room: resumedRoom });
    }

    if (actionData.action === 'update_queue') {
      if (room.host_user_id !== user.id) {
        return NextResponse.json({ error: 'Only the room host can edit the upcoming queue' }, { status: 403 });
      }
      if (room.status !== 'lobby') {
        return NextResponse.json({ error: 'Queue order can only be edited in the lobby before start' }, { status: 400 });
      }
      const deduped = [...new Set(actionData.player_queue)];
      const { data: updated } = await admin
        .from('auction_rooms')
        .update({ player_queue: deduped, version: room.version + 1 })
        .eq('id', room.id)
        .select()
        .single();
      return NextResponse.json({ ok: true, room: updated });
    }

    if (actionData.action === 'toggle_featured') {
      if (room.host_user_id !== user.id) {
        return NextResponse.json({ error: 'Only the room host can mark featured lots' }, { status: 403 });
      }
      const currentFeat: string[] = Array.isArray(room.featured_player_ids) ? room.featured_player_ids : [];
      const exists = currentFeat.includes(actionData.player_id);
      const nextFeat = exists
        ? currentFeat.filter((id) => id !== actionData.player_id)
        : [...currentFeat, actionData.player_id].slice(-20);
      const { data: updated } = await admin
        .from('auction_rooms')
        .update({ featured_player_ids: nextFeat, version: room.version + 1 })
        .eq('id', room.id)
        .select()
        .single();
      return NextResponse.json({ ok: true, room: updated });
    }

    if (actionData.action === 'mute_participant') {
      if (room.host_user_id !== user.id) {
        return NextResponse.json({ error: 'Only the room host can mute or unmute room chat members' }, { status: 403 });
      }
      const currentMuted: string[] = Array.isArray(room.muted_participant_ids) ? room.muted_participant_ids : [];
      const exists = currentMuted.includes(actionData.participant_id);
      const nextMuted = exists
        ? currentMuted.filter((id) => id !== actionData.participant_id)
        : [...currentMuted, actionData.participant_id];
      const { data: updated } = await admin
        .from('auction_rooms')
        .update({ muted_participant_ids: nextMuted, version: room.version + 1 })
        .eq('id', room.id)
        .select()
        .single();
      return NextResponse.json({ ok: true, room: updated });
    }

    if (actionData.action === 'set_auto_bid') {
      if (room.status !== 'lobby' && room.status !== 'live') {
        return NextResponse.json({ error: 'Auto-bid can only be set while room is active' }, { status: 400 });
      }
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

    if (actionData.action === 'reauction') {
      if (room.host_user_id !== user.id) {
        return NextResponse.json({ error: 'Only the host can start a re-auction round' }, { status: 403 });
      }
      const { data: reRes, error: reErr } = await admin.rpc('start_reauction_round', {
        p_room_id: room.id,
        p_player_ids: actionData.player_ids,
      });
      if (reErr) return NextResponse.json({ error: reErr.message }, { status: 500 });
      if (!reRes?.ok) return NextResponse.json({ error: reRes?.error ?? 'Re-auction refused' }, { status: 400 });
      return NextResponse.json(reRes);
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

      const { data: allPlayers } = await admin.from('players').select('*').range(0, 999);
      const playersList = (allPlayers ?? []) as Player[];
      const playerMap = new Map(playersList.map((p) => [p.id, p]));

      const existingQueue: string[] = Array.isArray(room.player_queue)
        ? [...new Set((room.player_queue as string[]).filter((id) => playerMap.has(id)))]
        : [];

      const built = buildAuctionPlayerPool(playersList, room.config ?? {});
      const queue = existingQueue.length >= 10 ? existingQueue : built.queueIds;

      const firstPlayer = playerMap.get(queue[0]);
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
          last_settled_lot: null,
          paused_remaining_seconds: null,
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
        content: `Auction is LIVE! ${queue.length} verified players queued across 10 clubs (${built.poolMode.replace('_', ' ')}).`,
      });

      return NextResponse.json({ ok: true, room: updatedRoom });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Room action failed' }, { status: 500 });
  }
}

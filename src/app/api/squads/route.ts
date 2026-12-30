import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const TacticalPresetSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().min(1).max(50),
  formation: z.enum(['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '4-1-2-1-2']),
  tactical_style: z.string().min(2).max(50),
  lineup: z.object({
    starters: z.record(z.string(), z.string().nullable()),
    bench: z.array(z.string()),
    reserves: z.array(z.string()).optional().default([]),
  }),
  updated_at: z.string(),
});

const SaveSquadSchema = z.object({
  room_id: z.string().uuid().nullable().optional(),
  participant_id: z.string().uuid().nullable().optional(),
  name: z.string().min(2).max(60),
  formation: z.enum(['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '4-1-2-1-2']),
  tactical_style: z.string().min(2).max(50).default('Balanced Possession'),
  lineup: z.object({
    starters: z.record(z.string(), z.string().nullable()),
    bench: z.array(z.string()),
    reserves: z.array(z.string()).optional().default([]),
  }),
  tactical_presets: z.array(TacticalPresetSchema).max(16).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { searchParams } = new URL(req.url);
    const roomId = searchParams.get('room_id');
    const participantId = searchParams.get('participant_id');

    const admin = createAdminClient();
    if (roomId && participantId) {
      const { data: rm } = await admin
        .from('auction_rooms')
        .select('id, visibility, host_user_id')
        .eq('id', roomId)
        .maybeSingle();
      if (rm?.visibility === 'private') {
        const { data: member } = user
          ? await admin
              .from('room_participants')
              .select('id')
              .eq('room_id', roomId)
              .eq('user_id', user.id)
              .maybeSingle()
          : { data: null };
        if (!user || (rm.host_user_id !== user.id && !member)) {
          return NextResponse.json({ error: 'Private room squad access restricted' }, { status: 403 });
        }
      }
      const { data: squad } = await admin
        .from('squads')
        .select('*')
        .eq('room_id', roomId)
        .eq('participant_id', participantId)
        .maybeSingle();
      return NextResponse.json({ squad: squad ?? null });
    }

    if (!user) return NextResponse.json({ squads: [] });

    const { data: squads } = await admin
      .from('squads')
      .select('*')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false });

    return NextResponse.json({ squads: squads ?? [] });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to load squads' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Sign in required to save squad setups' }, { status: 401 });
    }

    const rl = checkRateLimit(`squad_save:${user.id}`, 40, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = SaveSquadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid squad payload', details: parsed.error.flatten() }, { status: 400 });
    }

    const admin = createAdminClient();
    const requestedIds = [
      ...new Set(
        [
          ...Object.values(parsed.data.lineup.starters).filter(Boolean),
          ...parsed.data.lineup.bench,
          ...(parsed.data.lineup.reserves ?? []),
        ].filter(Boolean) as string[],
      ),
    ];

    // Strict Zero-Universal-XI & Ownership Enforcement:
    // Every player placed in a squad MUST be purchased in an auction by this manager.
    if (parsed.data.participant_id) {
      const { data: part } = await admin
        .from('room_participants')
        .select('id, user_id, room_id')
        .eq('id', parsed.data.participant_id)
        .maybeSingle();
      if (!part || part.user_id !== user.id) {
        return NextResponse.json({ error: 'You cannot modify another manager squad' }, { status: 403 });
      }
      if (parsed.data.room_id && part.room_id !== parsed.data.room_id) {
        return NextResponse.json({ error: 'Participant does not belong to specified room' }, { status: 403 });
      }
      if (requestedIds.length > 0) {
        const { data: ownedRows } = await admin
          .from('purchases')
          .select('player_id')
          .eq('participant_id', part.id);
        const ownedSet = new Set((ownedRows ?? []).map((r) => r.player_id));
        const unauthorized = requestedIds.filter((id) => !ownedSet.has(id));
        if (unauthorized.length > 0) {
          return NextResponse.json(
            {
              error: `Ownership violation: ${unauthorized.length} player(s) have not been purchased by this club in this room.`,
            },
            { status: 403 },
          );
        }
      }
    } else if (requestedIds.length > 0) {
      const { data: myParts } = await admin.from('room_participants').select('id').eq('user_id', user.id);
      const myPartIds = (myParts ?? []).map((p) => p.id);
      const { data: ownedRows } = myPartIds.length
        ? await admin.from('purchases').select('player_id').in('participant_id', myPartIds)
        : { data: [] };
      const ownedSet = new Set((ownedRows ?? []).map((r) => r.player_id));
      const unauthorized = requestedIds.filter((id) => !ownedSet.has(id));
      if (unauthorized.length > 0) {
        return NextResponse.json(
          {
            error: `Ownership violation: only players purchased in your auction Club Vault can be placed in a squad.`,
          },
          { status: 403 },
        );
      }
    }

    const payload: Record<string, unknown> = {
      room_id: parsed.data.room_id ?? null,
      participant_id: parsed.data.participant_id ?? null,
      user_id: user.id,
      name: parsed.data.name,
      formation: parsed.data.formation,
      tactical_style: parsed.data.tactical_style,
      lineup: parsed.data.lineup,
      updated_at: new Date().toISOString(),
    };
    if (parsed.data.tactical_presets !== undefined) {
      payload.tactical_presets = parsed.data.tactical_presets;
    }

    const postSquadFeed = async (squadName: string, formation: string, style: string, count: number) => {
      await admin.from('community_feed').insert({
        user_id: user.id,
        event_type: 'squad',
        club_name: squadName,
        title: `Updated Squad Formation (${formation})`,
        detail: `${squadName} locked a ${formation} (${style}) tactical arrangement with ${count} owned player(s).`,
        metadata: { formation, tactical_style: style, player_count: count },
      });
    };

    if (payload.room_id && payload.participant_id) {
      const { data, error } = await admin
        .from('squads')
        .upsert(payload, { onConflict: 'room_id,participant_id' })
        .select()
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      await postSquadFeed(parsed.data.name, parsed.data.formation, parsed.data.tactical_style, requestedIds.length);
      return NextResponse.json({ squad: data });
    }

    const { data: existing } = await admin
      .from('squads')
      .select('id')
      .eq('user_id', user.id)
      .is('room_id', null)
      .maybeSingle();

    if (existing) {
      const { data, error } = await admin.from('squads').update(payload).eq('id', existing.id).select().single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      await postSquadFeed(parsed.data.name, parsed.data.formation, parsed.data.tactical_style, requestedIds.length);
      return NextResponse.json({ squad: data });
    }

    const { data, error } = await admin.from('squads').insert(payload).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await postSquadFeed(parsed.data.name, parsed.data.formation, parsed.data.tactical_style, requestedIds.length);
    return NextResponse.json({ squad: data });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to save squad' }, { status: 500 });
  }
}

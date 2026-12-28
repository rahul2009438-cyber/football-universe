import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const SaveSquadSchema = z.object({
  room_id: z.string().uuid().nullable().optional(),
  participant_id: z.string().uuid().nullable().optional(),
  name: z.string().min(2).max(60),
  formation: z.enum(['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '4-1-2-1-2']),
  tactical_style: z.string().min(2).max(50).default('Balanced Possession'),
  lineup: z.object({
    starters: z.record(z.string(), z.string().nullable()),
    bench: z.array(z.string()),
  }),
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

    const body = await req.json();
    const parsed = SaveSquadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid squad payload', details: parsed.error.flatten() }, { status: 400 });
    }

    const admin = createAdminClient();

    // Enforce ownership if saving a room participant's squad
    if (parsed.data.participant_id) {
      const { data: part } = await admin
        .from('room_participants')
        .select('user_id')
        .eq('id', parsed.data.participant_id)
        .maybeSingle();
      if (!part || part.user_id !== user.id) {
        return NextResponse.json({ error: 'You cannot modify another manager squad' }, { status: 403 });
      }
    }

    const payload = {
      room_id: parsed.data.room_id ?? null,
      participant_id: parsed.data.participant_id ?? null,
      user_id: user.id,
      name: parsed.data.name,
      formation: parsed.data.formation,
      tactical_style: parsed.data.tactical_style,
      lineup: parsed.data.lineup,
      updated_at: new Date().toISOString(),
    };

    if (payload.room_id && payload.participant_id) {
      const { data, error } = await admin
        .from('squads')
        .upsert(payload, { onConflict: 'room_id,participant_id' })
        .select()
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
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
      return NextResponse.json({ squad: data });
    }

    const { data, error } = await admin.from('squads').insert(payload).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ squad: data });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to save squad' }, { status: 500 });
  }
}
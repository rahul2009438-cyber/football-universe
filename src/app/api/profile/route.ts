import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const ProfileUpdateSchema = z.object({
  display_name: z.string().min(2).max(50),
  preferred_club_id: z.string().nullable().optional(),
  bio: z.string().max(240).default(''),
});

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ profile: null, collection: [] });

    const admin = createAdminClient();
    const [{ data: profile }, { data: collection }] = await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      admin.from('player_collections').select('*, player:players(*)').eq('user_id', user.id),
    ]);

    return NextResponse.json({ profile: profile ?? null, collection: collection ?? [] });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Profile fetch failed' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const parsed = ProfileUpdateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid profile data' }, { status: 400 });

    const admin = createAdminClient();
    const { data, error } = await admin
      .from('profiles')
      .upsert(
        {
          id: user.id,
          username: user.email?.split('@')[0] ?? `mgr_${user.id.slice(0, 6)}`,
          display_name: parsed.data.display_name,
          preferred_club_id: parsed.data.preferred_club_id ?? null,
          bio: parsed.data.bio,
        },
        { onConflict: 'id' },
      )
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ profile: data });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Profile update failed' }, { status: 500 });
  }
}
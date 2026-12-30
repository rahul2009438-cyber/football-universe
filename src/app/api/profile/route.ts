import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const ProfileUpdateSchema = z.object({
  display_name: z.string().min(2).max(50).optional(),
  preferred_club_id: z.string().nullable().optional(),
  bio: z.string().max(240).optional(),
  country: z.string().min(2).max(60).optional(),
  is_public: z.boolean().optional(),
  preferences: z
    .object({
      theme: z.enum(['dark', 'light']).optional(),
      art_style: z.enum(['anime', 'realistic']).optional(),
      sound_enabled: z.boolean().optional(),
      sound_volume: z.number().min(0).max(1).optional(),
      currency: z.enum(['EUR', 'USD', 'INR']).optional(),
      language: z.enum(['en', 'bn', 'hi', 'es', 'fr', 'pt']).optional(),
      timezone: z.string().max(80).optional(),
      region: z.string().max(40).optional(),
      show_activity_public: z.boolean().optional(),
      dashboard_panels: z.array(z.string()).max(12).optional(),
    })
    .optional(),
});

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ profile: null, collection: [], watchlist: [], roomCount: 0 });

    const admin = createAdminClient();
    const [{ data: profile }, { data: collection }, { data: watchlist }, { count: participations }] = await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      admin.from('player_collections').select('*, player:players(*)').eq('user_id', user.id),
      admin.from('player_watchlists').select('*, player:players(*)').eq('user_id', user.id),
      admin.from('room_participants').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    ]);

    return NextResponse.json({
      profile: profile ?? null,
      collection: collection ?? [],
      watchlist: watchlist ?? [],
      participations: participations ?? 0,
    });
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
    const rl = checkRateLimit(`profile_put:${user.id}`, 40, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = ProfileUpdateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid profile data' }, { status: 400 });

    const admin = createAdminClient();
    const { data: existing } = await admin.from('profiles').select('*').eq('id', user.id).maybeSingle();

    const { data, error } = await admin
      .from('profiles')
      .upsert(
        {
          id: user.id,
          username: existing?.username ?? user.email?.split('@')[0] ?? `mgr_${user.id.slice(0, 6)}`,
          display_name: parsed.data.display_name ?? existing?.display_name ?? user.email?.split('@')[0] ?? 'Manager',
          preferred_club_id:
            parsed.data.preferred_club_id !== undefined ? parsed.data.preferred_club_id : existing?.preferred_club_id ?? null,
          bio: parsed.data.bio !== undefined ? parsed.data.bio : existing?.bio ?? '',
          country: parsed.data.country ?? existing?.country ?? 'Global',
          is_public: parsed.data.is_public !== undefined ? parsed.data.is_public : existing?.is_public ?? true,
          preferences: parsed.data.preferences
            ? { ...(existing?.preferences ?? {}), ...parsed.data.preferences }
            : existing?.preferences ?? undefined,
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

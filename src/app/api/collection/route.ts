import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const ToggleCollectionSchema = z.object({
  player_id: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Sign in required to save cards' }, { status: 401 });
    const rl = checkRateLimit(`collection_post:${user.id}`, 60, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = ToggleCollectionSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid player ID' }, { status: 400 });

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from('player_collections')
      .select('id')
      .eq('user_id', user.id)
      .eq('player_id', parsed.data.player_id)
      .maybeSingle();

    if (existing) {
      await admin.from('player_collections').delete().eq('id', existing.id);
      return NextResponse.json({ saved: false });
    }

    await admin.from('player_collections').insert({
      user_id: user.id,
      player_id: parsed.data.player_id,
      acquired_via: 'scouted',
    });
    return NextResponse.json({ saved: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Collection update failed' }, { status: 500 });
  }
}

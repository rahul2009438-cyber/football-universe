import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const UpsertWatchlistSchema = z.object({
  player_id: z.string().min(1),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
  max_personal_bid: z.number().int().min(1).max(10000).nullable().optional(),
  preferred_position: z.string().max(10).nullable().optional(),
  notes: z.string().max(240).optional().default(''),
});

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ watchlist: [] });

    const admin = createAdminClient();
    const { data, error } = await admin
      .from('player_watchlists')
      .select('*, player:players(*)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ watchlist: data ?? [] });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Watchlist error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Sign in required to manage your private watchlist' }, { status: 401 });
    }
    const rl = checkRateLimit(`watchlist_write:${user.id}`, 60, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = UpsertWatchlistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid watchlist entry', details: parsed.error.flatten() }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data, error } = await admin
      .from('player_watchlists')
      .upsert(
        {
          user_id: user.id,
          player_id: parsed.data.player_id,
          priority: parsed.data.priority,
          max_personal_bid: parsed.data.max_personal_bid ?? null,
          preferred_position: parsed.data.preferred_position ?? null,
          notes: parsed.data.notes ?? '',
        },
        { onConflict: 'user_id,player_id' },
      )
      .select('*, player:players(*)')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ item: data });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to update watchlist' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const playerId = searchParams.get('player_id');
    if (!playerId) return NextResponse.json({ error: 'player_id required' }, { status: 400 });

    const admin = createAdminClient();
    await admin.from('player_watchlists').delete().eq('user_id', user.id).eq('player_id', playerId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Delete failed' }, { status: 500 });
  }
}

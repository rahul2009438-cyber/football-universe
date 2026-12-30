import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const CreateChallengeSchema = z.object({
  title: z.string().min(3).max(80),
  description: z.string().max(240).default(''),
  challenge_type: z
    .enum(['budget_efficiency', 'chem_synergy', 'legends_build', 'u23_showcase', 'balanced_xi'])
    .default('balanced_xi'),
  creator_room_code: z.string().max(12).optional().nullable(),
});

const AcceptChallengeSchema = z.object({
  challenge_id: z.string().uuid(),
  opponent_room_code: z.string().max(12).optional().nullable(),
});

export async function GET() {
  try {
    const admin = createAdminClient();
    const { data: challenges, error } = await admin
      .from('club_challenges')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const userIds = [
      ...new Set(
        (challenges ?? []).flatMap((c) => [c.creator_id, c.opponent_id].filter((x): x is string => Boolean(x))),
      ),
    ];
    const [{ data: profiles }, { data: identities }] = await Promise.all([
      userIds.length ? admin.from('profiles').select('id, display_name, username').in('id', userIds) : { data: [] },
      userIds.length ? admin.from('club_identities').select('user_id, custom_name').in('user_id', userIds) : { data: [] },
    ]);
    const profMap = new Map((profiles ?? []).map((p) => [p.id, p.display_name ?? p.username]));
    const clubMap = new Map((identities ?? []).map((i) => [i.user_id, i.custom_name]));

    const enriched = (challenges ?? []).map((c) => ({
      ...c,
      creator_name: profMap.get(c.creator_id) ?? 'Manager',
      creator_club: clubMap.get(c.creator_id) ?? 'Club',
      opponent_name: c.opponent_id ? profMap.get(c.opponent_id) ?? 'Challenger' : null,
      opponent_club: c.opponent_id ? clubMap.get(c.opponent_id) ?? 'Club' : null,
    }));

    return NextResponse.json({ challenges: enriched });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Challenges fetch failed' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Sign in required to create challenges' }, { status: 401 });

    const rl = checkRateLimit(`challenge:${user.id}`, 15, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = CreateChallengeSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid challenge data' }, { status: 400 });

    const admin = createAdminClient();
    const { data, error } = await admin
      .from('club_challenges')
      .insert({
        creator_id: user.id,
        title: parsed.data.title.trim(),
        description: parsed.data.description.trim(),
        challenge_type: parsed.data.challenge_type,
        creator_room_code: parsed.data.creator_room_code ? parsed.data.creator_room_code.toUpperCase() : null,
        status: 'open',
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ challenge: data });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Challenge creation failed' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });

    const rl = checkRateLimit(`challenge_accept:${user.id}`, 20, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = AcceptChallengeSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid challenge accept payload' }, { status: 400 });

    const admin = createAdminClient();
    const { data: existing } = await admin.from('club_challenges').select('*').eq('id', parsed.data.challenge_id).maybeSingle();
    if (!existing) return NextResponse.json({ error: 'Challenge not found' }, { status: 404 });
    if (existing.creator_id === user.id) {
      return NextResponse.json({ error: 'Wait for another manager to accept your challenge' }, { status: 400 });
    }
    if (existing.status !== 'open') {
      return NextResponse.json({ error: 'Challenge is no longer open' }, { status: 409 });
    }

    const { data, error } = await admin
      .from('club_challenges')
      .update({
        opponent_id: user.id,
        opponent_room_code: parsed.data.opponent_room_code ? parsed.data.opponent_room_code.toUpperCase() : null,
        status: 'accepted',
      })
      .eq('id', existing.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await admin.from('notifications').insert({
      user_id: existing.creator_id,
      kind: 'challenge_accepted',
      title: 'Club Challenge Accepted',
      body: `Another manager accepted your "${existing.title}" squad-building challenge!`,
      link_url: '/community',
    });

    return NextResponse.json({ challenge: data });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Challenge accept failed' }, { status: 500 });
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
    const id = searchParams.get('id');
    if (!id || !z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'Valid challenge id required' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: deleted } = await admin
      .from('club_challenges')
      .delete()
      .eq('id', id)
      .eq('creator_id', user.id)
      .eq('status', 'open')
      .select('id')
      .maybeSingle();

    if (!deleted) return NextResponse.json({ error: 'Open challenge not found or unauthorized' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Delete failed' }, { status: 500 });
  }
}

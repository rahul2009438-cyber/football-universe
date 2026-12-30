import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const FriendActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('request'),
    target_user_id: z.string().uuid(),
  }),
  z.object({
    action: z.literal('respond'),
    friendship_id: z.string().uuid(),
    decision: z.enum(['accepted', 'declined']),
  }),
]);

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ friends: [], incoming: [], outgoing: [], suggestions: [] });

    const admin = createAdminClient();
    const [{ data: rows }, { data: profiles }, { data: identities }] = await Promise.all([
      admin
        .from('friendships')
        .select('*')
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
        .order('updated_at', { ascending: false }),
      admin
        .from('profiles')
        .select('id, username, display_name, country, manager_level, reputation_points, is_public')
        .eq('is_public', true)
        .limit(60),
      admin.from('club_identities').select('user_id, custom_name').eq('is_public', true),
    ]);

    const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));
    const clubMap = new Map((identities ?? []).map((c) => [c.user_id, c.custom_name]));
    const connectedIds = new Set<string>([user.id]);

    const friends: unknown[] = [];
    const incoming: unknown[] = [];
    const outgoing: unknown[] = [];

    for (const row of rows ?? []) {
      const otherId = row.requester_id === user.id ? row.addressee_id : row.requester_id;
      connectedIds.add(otherId);
      const prof = profMap.get(otherId);
      const item = {
        friendship_id: row.id,
        status: row.status,
        other_user_id: otherId,
        display_name: prof?.display_name ?? prof?.username ?? 'Manager',
        username: prof?.username ?? 'manager',
        country: prof?.country ?? 'Global',
        club_name: clubMap.get(otherId) ?? 'Independent Club',
        manager_level: prof?.manager_level ?? 1,
        created_at: row.created_at,
      };
      if (row.status === 'accepted') friends.push(item);
      else if (row.status === 'pending' && row.addressee_id === user.id) incoming.push(item);
      else if (row.status === 'pending' && row.requester_id === user.id) outgoing.push(item);
    }

    const suggestions = (profiles ?? [])
      .filter((p) => !connectedIds.has(p.id))
      .slice(0, 12)
      .map((p) => ({
        user_id: p.id,
        display_name: p.display_name,
        username: p.username,
        country: p.country ?? 'Global',
        club_name: clubMap.get(p.id) ?? 'Independent Club',
        manager_level: p.manager_level ?? 1,
      }));

    return NextResponse.json({ friends, incoming, outgoing, suggestions });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Friends fetch failed' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Sign in required for Friends Network' }, { status: 401 });

    const rl = checkRateLimit(`friends:${user.id}`, 30, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = FriendActionSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid friend request payload' }, { status: 400 });

    const admin = createAdminClient();
    const { data: myProf } = await admin.from('profiles').select('display_name, username').eq('id', user.id).maybeSingle();
    const myName = myProf?.display_name ?? myProf?.username ?? 'Manager';

    if (parsed.data.action === 'request') {
      const targetId = parsed.data.target_user_id;
      if (targetId === user.id) return NextResponse.json({ error: 'Cannot add yourself' }, { status: 400 });

      const { data: existing } = await admin
        .from('friendships')
        .select('*')
        .or(`and(requester_id.eq.${user.id},addressee_id.eq.${targetId}),and(requester_id.eq.${targetId},addressee_id.eq.${user.id})`)
        .maybeSingle();

      if (existing) {
        return NextResponse.json({ friendship: existing, alreadyExists: true });
      }

      const { data: row, error } = await admin
        .from('friendships')
        .insert({ requester_id: user.id, addressee_id: targetId, status: 'pending' })
        .select()
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await admin.from('notifications').insert({
        user_id: targetId,
        kind: 'friend_request',
        title: 'New Friend Request',
        body: `${myName} wants to connect in Football Universe Friends Network.`,
        link_url: '/community',
      });

      return NextResponse.json({ friendship: row });
    }

    const { data: targetRow } = await admin
      .from('friendships')
      .select('*')
      .eq('id', parsed.data.friendship_id)
      .maybeSingle();
    if (!targetRow || targetRow.addressee_id !== user.id) {
      return NextResponse.json({ error: 'Friend request not found or unauthorized' }, { status: 403 });
    }
    if (targetRow.status !== 'pending') {
      return NextResponse.json({ error: 'Friend request has already been responded to' }, { status: 409 });
    }

    const { data: updated, error } = await admin
      .from('friendships')
      .update({ status: parsed.data.decision, updated_at: new Date().toISOString() })
      .eq('id', targetRow.id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (parsed.data.decision === 'accepted') {
      await admin.from('notifications').insert({
        user_id: targetRow.requester_id,
        kind: 'friend_accepted',
        title: 'Friend Request Accepted',
        body: `${myName} accepted your friend connection.`,
        link_url: `/club/share/${user.id}`,
      });
    }

    return NextResponse.json({ friendship: updated });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Friend action failed' }, { status: 500 });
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
      return NextResponse.json({ error: 'Valid friendship id required' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: deleted } = await admin
      .from('friendships')
      .delete()
      .eq('id', id)
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
      .select('id')
      .maybeSingle();
    if (!deleted) return NextResponse.json({ error: 'Friendship not found' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Remove friend failed' }, { status: 500 });
  }
}

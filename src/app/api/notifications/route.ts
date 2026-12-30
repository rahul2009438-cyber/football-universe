import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const MarkReadSchema = z
  .object({
    id: z.string().uuid().optional(),
    mark_all: z.boolean().optional(),
  })
  .refine((v) => v.mark_all === true || Boolean(v.id), {
    message: 'Provide notification id or mark_all: true',
  });

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ notifications: [], unreadCount: 0 });

    const rl = checkRateLimit(`notif_get:${user.id}`, 60, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    // Uses authenticated RLS-scoped client + explicit user_id filter (defense in depth)
    const { data, error } = await supabase
      .from('notifications')
      .select('id, user_id, kind, title, body, link_url, is_read, metadata, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const rows = data ?? [];
    const unreadCount = rows.filter((n) => !n.is_read).length;
    return NextResponse.json({ notifications: rows, unreadCount });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Notifications failed' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const rl = checkRateLimit(`notif_put:${user.id}`, 40, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json().catch(() => null);
    const parsed = MarkReadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Provide notification id or mark_all: true' }, { status: 400 });
    }

    if (parsed.data.mark_all) {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .eq('is_read', false);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    const { data: updated, error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', parsed.data.id!)
      .eq('user_id', user.id)
      .select('id')
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!updated) return NextResponse.json({ error: 'Notification not found' }, { status: 404 });

    return NextResponse.json({ ok: true, id: updated.id });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Update failed' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const rl = checkRateLimit(`notif_del:${user.id}`, 40, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id || !z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'Valid notification id required' }, { status: 400 });
    }

    const { data: deleted, error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)
      .select('id')
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!deleted) return NextResponse.json({ error: 'Notification not found' }, { status: 404 });

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Delete failed' }, { status: 500 });
  }
}
